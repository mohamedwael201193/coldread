// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice Unit tests for PqcLib against the etched mocks.
contract PqcLibTest is Base {
    bytes internal pk;
    bytes internal sig;
    bytes internal message;

    function setUp() public override {
        super.setUp();
        pk = _bytes("actors.employer.pk");
        // A valid triple for the employer over the job-1 create digest.
        sig = _bytes('jobs."1".createSig');
        message = PqcLib.pqMessage(_b32('jobs."1".createDigest'));
        _allow(pk, sig, message);
    }

    function testVerifyValid() public view {
        assertTrue(PqcLib.verify(pk, sig, message));
    }

    function testVerifyWrongSig() public {
        bytes memory bad = _bytes('jobs."2".createSig');
        _allow(pk, bad, message); // registered, but it is job 2's signature
        assertFalse(PqcLib.verify(pk, bad, message));
    }

    function testVerifyUnregisteredTriple() public view {
        bytes memory other = _bytes('jobs."2".createSig');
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
        assertTrue(PqcLib.verifyForKey(_addr("actors.employer.address"), keccak256(pk), message, sig));
    }

    function testVerifyForKeyWrongPin() public view {
        assertFalse(
            PqcLib.verifyForKey(_addr("actors.employer.address"), keccak256(abi.encodePacked("nope")), message, sig)
        );
    }

    function testVerifyForKeyUnregistered() public view {
        assertFalse(PqcLib.verifyForKey(address(0x9999), bytes32(0), message, sig));
    }

    function testCheckKeyOk() public view {
        (PqcLib.KeyCheck code, bytes memory got) = PqcLib.checkKey(_addr("actors.employer.address"), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.Ok));
        assertEq(keccak256(got), keccak256(pk));
    }

    function testCheckKeyPinnedOk() public view {
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_addr("actors.employer.address"), keccak256(pk));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.Ok));
    }

    function testCheckKeyPinnedMismatch() public view {
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_addr("actors.employer.address"), bytes32(uint256(1)));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.KeyMismatch));
    }

    function testCheckKeyNotRegistered() public view {
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(address(0x9999), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.NotRegistered));
    }

    function testCheckKeyNotProven() public {
        MockPqcKeys(KEYS).setKey(_addr("actors.employer.address"), true, 1, pk, false);
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_addr("actors.employer.address"), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.NotProven));
    }

    function testCheckKeyUnsupportedAlgo() public {
        MockPqcKeys(KEYS).setKey(_addr("actors.employer.address"), true, 2, pk, true);
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_addr("actors.employer.address"), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.UnsupportedAlgo));
    }

    function testCheckKeyBadLength() public {
        MockPqcKeys(KEYS).setKey(_addr("actors.employer.address"), true, 1, new bytes(100), true);
        (PqcLib.KeyCheck code,) = PqcLib.checkKey(_addr("actors.employer.address"), bytes32(0));
        assertEq(uint256(code), uint256(PqcLib.KeyCheck.BadKeyLength));
    }

    function testRequireKeyReverts() public {
        MockPqcKeys(KEYS).clearKey(_addr("actors.employer.address"));
        vm.expectRevert(PqcLib.NotRegistered.selector);
        PqcLib.requireKey(_addr("actors.employer.address"), bytes32(0));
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
