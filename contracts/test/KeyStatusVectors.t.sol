// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice Malformed key-status layout vectors (plan §6.2.2): the strict
///         decoder in PqcLib.keyStatus must reject every malformed reply
///         and accept exactly the well-formed ones. The RawMock returns the
///         bytes verbatim (no ABI re-encoding), so each vector is precisely
///         the returndata the decoder sees.
contract KeyStatusVectorsTest is Base {
    RawMockPqcKeys internal raw;
    bytes internal pk;

    function setUp() public override {
        super.setUp();
        raw = new RawMockPqcKeys();
        vm.etch(KEYS, address(raw).code);
        pk = _bytes("actors/employer.pk"); // real ML-DSA-87 key, 2592 bytes
    }

    // ---- vector builders ----

    /// @dev Well-formed reply: abi.encode(registered, algoId, pubkey,
    ///      possessionProven) lays out exactly as the decoder expects
    ///      (bytes offset 0x80, length word, padded key).
    function _validRaw(bool registered, uint8 algo, bytes memory key, bool possession)
        internal
        pure
        returns (bytes memory)
    {
        return abi.encode(registered, algo, key, possession);
    }

    function _copy(bytes memory data) internal pure returns (bytes memory out) {
        out = new bytes(data.length);
        for (uint256 i; i < data.length; i++) {
            out[i] = data[i];
        }
    }

    /// @dev Replace head word `wordIndex` (0 registered, 1 algo, 2 offset,
    ///      3 possession, 4 length) with `value`.
    function _mutateWord(bytes memory data, uint256 wordIndex, bytes32 value) internal pure returns (bytes memory out) {
        out = _copy(data);
        assembly {
            mstore(add(add(out, 32), mul(wordIndex, 32)), value)
        }
    }

    function _truncate(bytes memory data, uint256 len) internal pure returns (bytes memory out) {
        out = new bytes(len);
        for (uint256 i; i < len; i++) {
            out[i] = data[i];
        }
    }

    function _setRaw(bytes memory data) internal {
        // Set on the ETCHED address: vm.etch copies code, not storage, so
        // the original deployment's storage is invisible to the decoder.
        RawMockPqcKeys(KEYS).setReturn(data);
    }

    function _employer() internal view returns (address) {
        return _addr("actors/employer.address");
    }

    // ---- well-formed vectors ----

    function testValidRegisteredProven() public {
        _setRaw(_validRaw(true, 1, pk, true));
        PqcLib.KeyStatus memory st = PqcLib.keyStatus(_employer());
        assertTrue(st.ok);
        assertTrue(st.registered);
        assertEq(st.algoId, 1);
        assertTrue(st.possessionProven);
        assertEq(keccak256(st.pubkey), keccak256(pk));
    }

    function testValidUnregistered() public {
        _setRaw(_validRaw(false, 1, "", false));
        PqcLib.KeyStatus memory st = PqcLib.keyStatus(_employer());
        assertTrue(st.ok);
        assertFalse(st.registered);
        assertEq(st.pubkey.length, 0);
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_employer(), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.NotRegistered));
    }

    function testValidRegisteredUnproven() public {
        _setRaw(_validRaw(true, 1, pk, false));
        PqcLib.KeyStatus memory st = PqcLib.keyStatus(_employer());
        assertTrue(st.ok);
        assertFalse(st.possessionProven);
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_employer(), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.NotProven));
    }

    function testValidAlgo2() public {
        _setRaw(_validRaw(true, 2, pk, true));
        PqcLib.KeyStatus memory st = PqcLib.keyStatus(_employer());
        assertTrue(st.ok);
        assertEq(st.algoId, 2);
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_employer(), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.UnsupportedAlgo));
    }

    function testValidEmptyKeyBoundary160() public {
        // len 0: the reply is exactly 160 bytes, the minimum well-formed size.
        bytes memory data = _validRaw(true, 1, "", true);
        assertEq(data.length, 160);
        _setRaw(data);
        PqcLib.KeyStatus memory st = PqcLib.keyStatus(_employer());
        assertTrue(st.ok);
        assertEq(st.pubkey.length, 0);
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_employer(), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.BadKeyLength));
    }

    function testValidPkExactly8192() public {
        // MAX_PUBKEY_LEN is inclusive: a 8192-byte key decodes fine.
        bytes memory big = new bytes(8192);
        _setRaw(_validRaw(true, 1, big, true));
        PqcLib.KeyStatus memory st = PqcLib.keyStatus(_employer());
        assertTrue(st.ok);
        assertEq(st.pubkey.length, 8192);
    }

    function testCheckKeyPinnedThroughRaw() public {
        _setRaw(_validRaw(true, 1, pk, true));
        (PqcLib.KeyCheck code, bytes memory got) = PqcLib.checkKey(_employer(), keccak256(pk));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.Ok));
        assertEq(keccak256(got), keccak256(pk));
        (code,) = PqcLib.checkKey(_employer(), bytes32(uint256(1)));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.KeyMismatch));
    }

    // ---- malformed vectors: every one must decode to ok == false ----

    function testEmptyReturn() public {
        _setRaw("");
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testShortReturn32() public {
        _setRaw(_truncate(_validRaw(true, 1, pk, true), 32));
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testShortReturn159() public {
        // One byte short of the 160-byte minimum head.
        _setRaw(_truncate(_validRaw(true, 1, pk, true), 159));
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testBadOffsetLow() public {
        bytes memory data = _mutateWord(_validRaw(true, 1, pk, true), 2, bytes32(uint256(0x60)));
        _setRaw(data);
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testBadOffsetHigh() public {
        bytes memory data = _mutateWord(_validRaw(true, 1, pk, true), 2, bytes32(uint256(0xa0)));
        _setRaw(data);
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testTrailingBytes() public {
        bytes memory data = abi.encodePacked(_validRaw(true, 1, pk, true), bytes32(uint256(0)));
        _setRaw(data);
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testTrailingByte() public {
        bytes memory data = abi.encodePacked(_validRaw(true, 1, pk, true), bytes1(0x00));
        _setRaw(data);
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testRegisteredTwo() public {
        bytes memory data = _mutateWord(_validRaw(true, 1, pk, true), 0, bytes32(uint256(2)));
        _setRaw(data);
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testPossessionTwo() public {
        bytes memory data = _mutateWord(_validRaw(true, 1, pk, true), 3, bytes32(uint256(2)));
        _setRaw(data);
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testAlgo256() public {
        bytes memory data = _mutateWord(_validRaw(true, 1, pk, true), 1, bytes32(uint256(256)));
        _setRaw(data);
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testLenTooLarge() public {
        // Length word 8193 > MAX_PUBKEY_LEN (8192).
        bytes memory data = _mutateWord(_validRaw(true, 1, pk, true), 4, bytes32(uint256(8193)));
        _setRaw(data);
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testLenMismatchShort() public {
        // Length word says 100 bytes but 2592 bytes of key follow.
        bytes memory data = _mutateWord(_validRaw(true, 1, pk, true), 4, bytes32(uint256(100)));
        _setRaw(data);
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testLenMismatchLong() public {
        // Length word says 3000 bytes but only 2592 follow.
        bytes memory data = _mutateWord(_validRaw(true, 1, pk, true), 4, bytes32(uint256(3000)));
        _setRaw(data);
        assertFalse(PqcLib.keyStatus(_employer()).ok);
    }

    function testPrecompileReverts() public {
        RawMockPqcKeys(KEYS).setRevert(true);
        assertFalse(PqcLib.keyStatus(_employer()).ok);
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_employer(), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.Unavailable));
    }

    function testMalformedMapsToUnavailable() public {
        // Any malformed reply surfaces as KeyCheck.Unavailable (not a
        // silent misread): spot-check the bad-offset vector through checkKey.
        bytes memory data = _mutateWord(_validRaw(true, 1, pk, true), 2, bytes32(uint256(0x60)));
        _setRaw(data);
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_employer(), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.Unavailable));
    }
}
