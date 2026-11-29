// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

contract RequireKeyHarness {
    /// @dev External wrapper so vm.expectRevert can observe PqcLib.requireKey's
    /// revert: expectRevert does not work on internal library calls (it
    /// intercepts the library's inner staticcall instead — Foundry 1.8.6).
    function requireKeyExternal(address account, bytes32 pinned) external view returns (bytes memory) {
        return PqcLib.requireKey(account, pinned);
    }
}

/// @notice Unit tests for PqcLib against the etched mocks.
contract PqcLibTest is Base {
    bytes internal pk;
    bytes internal sig;
    bytes internal message;
    RequireKeyHarness internal harness;

    function setUp() public override {
        super.setUp();
        harness = new RequireKeyHarness();
        pk = _bytes("actors/employer.pk");
        // A valid triple for the employer over the job-1 create digest.
        sig = _bytes("jobs/job1.createSig");
        message = PqcLib.pqMessage(_b32("jobs/job1.createDigest"));
        _allow(pk, sig, message);
    }

    function testVerifyValid() public view {
        assertTrue(PqcLib.verify(pk, sig, message));
    }

    function testVerifyWrongSig() public {
        // Job 2's signature over job 1's message: the triple is NOT
        // registered, so the mock refuses it (this is not a crypto check,
        // the real-crypto suite does that; the mock only allows exact triples).
        bytes memory bad = _bytes("jobs/job2.createSig");
        assertFalse(PqcLib.verify(pk, bad, message));
    }

    function testVerifyUnregisteredTriple() public view {
        bytes memory other = _bytes("jobs/job2.createSig");
        assertFalse(PqcLib.verify(pk, other, message));
    }

    function testVerifyWrongPkLength() public view {
        bytes memory shortPk = new bytes(2591);
        assertFalse(PqcLib.verify(shortPk, sig, message));
    }

    function testVerifyWrongSigLength() public view {
        bytes memory shortSig = new bytes(4626);
        assertFalse(PqcLib.verify(pk, shortSig, message));
    }

    function testVerifyForKeyPinned() public view {
        assertTrue(PqcLib.verifyForKey(_addr("actors/employer.address"), keccak256(pk), message, sig));
    }

    function testVerifyForKeyWrongPin() public view {
        assertFalse(
            PqcLib.verifyForKey(_addr("actors/employer.address"), keccak256(abi.encodePacked("nope")), message, sig)
        );
    }

    function testVerifyForKeyUnregistered() public view {
        assertFalse(PqcLib.verifyForKey(address(0x9999), bytes32(0), message, sig));
    }

    function testCheckKeyOk() public view {
        (PqcLib.KeyCheck code, bytes memory got) = PqcLib.checkKey(_addr("actors/employer.address"), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.Ok));
        assertEq(keccak256(got), keccak256(pk));
    }

    function testCheckKeyPinnedOk() public view {
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_addr("actors/employer.address"), keccak256(pk));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.Ok));
    }

    function testCheckKeyPinnedMismatch() public view {
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_addr("actors/employer.address"), bytes32(uint256(1)));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.KeyMismatch));
    }

    function testCheckKeyNotRegistered() public view {
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(address(0x9999), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.NotRegistered));
    }

    function testCheckKeyNotProven() public {
        MockPqcKeys(KEYS).setKey(_addr("actors/employer.address"), true, 1, pk, false);
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_addr("actors/employer.address"), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.NotProven));
    }

    function testCheckKeyUnsupportedAlgo() public {
        MockPqcKeys(KEYS).setKey(_addr("actors/employer.address"), true, 2, pk, true);
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_addr("actors/employer.address"), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.UnsupportedAlgo));
    }

    function testCheckKeyBadLength() public {
        MockPqcKeys(KEYS).setKey(_addr("actors/employer.address"), true, 1, new bytes(100), true);
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_addr("actors/employer.address"), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.BadKeyLength));
    }

    function testRequireKeyReverts() public {
        MockPqcKeys(KEYS).clearKey(_addr("actors/employer.address"));
        vm.expectRevert(PqcLib.NotRegistered.selector);
        harness.requireKeyExternal(_addr("actors/employer.address"), bytes32(0));
    }

    function testRequireKeyRevertsNotProven() public {
        // PoP-false key: checkKey returns NotProven (pin is correct, so the
        // pin check cannot fire first) and requireKey reverts PossessionNotProven.
        MockPqcKeys(KEYS).setKey(_addr("actors/employer.address"), true, 1, pk, false);
        vm.expectRevert(PqcLib.PossessionNotProven.selector);
        harness.requireKeyExternal(_addr("actors/employer.address"), keccak256(pk));
    }

    function testRequireKeyRevertsUnavailable() public {
        // Precompile reverts / malformed reply: keyStatus ok=false, checkKey
        // returns Unavailable, requireKey reverts KeyUnavailable.
        RawMockPqcKeys raw = new RawMockPqcKeys();
        vm.etch(KEYS, address(raw).code);
        RawMockPqcKeys(KEYS).setRevert(true);
        vm.expectRevert(PqcLib.KeyUnavailable.selector);
        harness.requireKeyExternal(_addr("actors/employer.address"), bytes32(0));
    }

    function testKeyStatusUnregisteredShort() public view {
        PqcLib.KeyStatus memory st = PqcLib.keyStatus(address(0x9999));
        assertTrue(st.ok); // mock returns a well-formed unregistered tuple
        assertFalse(st.registered);
        assertEq(st.pubkey.length, 0);
    }

    function testPrecompilesView() public view {
        (address v, address k) = cold.precompiles();
        assertEq(v, VERIFY);
        assertEq(k, KEYS);
    }
}
