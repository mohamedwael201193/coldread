// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import { Test, console } from "forge-std/Test.sol";
import { PqcLib } from "../src/PqcLib.sol";

/// @notice Live precompile conformance on Diana (eth_call only — no funding,
/// no transaction is ever sent). Forks Diana at the latest block and calls
/// the REAL 0x0a01 (verify) and 0x0a02 (keyStatus) precompiles through the
/// same PqcLib the contract uses. Run with:
///   FOUNDRY_PROFILE=live forge test
/// Record the fork block + date in docs/PRECOMPILE_CONFORMANCE.md (G8).
contract LiveDianaTest is Test {
    address internal constant VERIFY = 0x0000000000000000000000000000000000000a01;
    address internal constant KEYS = 0x0000000000000000000000000000000000000a02;
    // Pocket Drop's real deployer — a known ML-DSA-87-registered account on
    // Diana. Read-only use: we only call pqcKeyStatus on it.
    address internal constant PD_DEPLOYER = 0x392f50b1955a827458A320205e19acf7C664f116;
    address internal constant NOBODY = 0x0000000000000000000000000000000000000001;

    uint256 internal forkBlock;

    function setUp() public {
        uint256 forkId = vm.createSelectFork("diana");
        forkBlock = block.number;
        console.log("live fork: diana block", forkBlock, "forkId", forkId);
    }

    function _ffiKeygen(bytes32 seed) internal returns (bytes memory pk) {
        string[] memory argv = new string[](4);
        argv[0] = "node";
        argv[1] = "script/ffi/mldsa.mjs";
        argv[2] = "keygen";
        argv[3] = vm.toString(seed);
        return abi.decode(vm.ffi(argv), (bytes));
    }

    function _ffiPqMsg(bytes32 digest) internal returns (bytes memory msgBytes) {
        string[] memory argv = new string[](4);
        argv[0] = "node";
        argv[1] = "script/ffi/mldsa.mjs";
        argv[2] = "pqmsg";
        argv[3] = vm.toString(digest);
        return abi.decode(vm.ffi(argv), (bytes));
    }

    function _ffiSign(bytes32 seed, bytes memory msgBytes) internal returns (bytes memory sig) {
        string[] memory argv = new string[](5);
        argv[0] = "node";
        argv[1] = "script/ffi/mldsa.mjs";
        argv[2] = "sign";
        argv[3] = vm.toString(seed);
        argv[4] = vm.toString(msgBytes);
        return abi.decode(vm.ffi(argv), (bytes));
    }

    function testLiveKeyStatusRegistered() public {
        PqcLib.KeyStatus memory st = PqcLib.keyStatus(PD_DEPLOYER);
        console.log("registered deployer: ok", st.ok, "algo", st.algoId, "pkLen", st.pubkey.length, "pop", st.possessionProven);
        assertTrue(st.ok, "keyStatus call failed");
        assertTrue(st.registered, "pocket-drop deployer must be registered on Diana");
        assertEq(st.algoId, 1, "ML-DSA-87 algoId must be 1");
        assertEq(st.pubkey.length, 2592, "ML-DSA-87 pk must be 2592 bytes");
        assertTrue(st.possessionProven, "deployer key must be PoP-proven");
    }

    function testLiveKeyStatusUnregistered() public {
        PqcLib.KeyStatus memory st = PqcLib.keyStatus(NOBODY);
        assertTrue(st.ok, "keyStatus call failed");
        assertFalse(st.registered, "0x...0001 must not be registered");
    }

    function testLiveKeyStatusRawLayout() public {
        // The strict decoder in PqcLib expects: first word 0x80 (bytes offset),
        // total length 160 + 32*ceil(pkLen/32). For a 2592-byte key: 2752.
        (bool ok, bytes memory ret) = KEYS.staticcall(
            abi.encodeWithSignature("pqcKeyStatus(address)", PD_DEPLOYER)
        );
        assertTrue(ok, "raw keyStatus staticcall failed");
        assertEq(ret.length, 2752, "raw keyStatus return must be 2752 bytes for a 2592-byte key");
        assertEq(uint256(bytes32(ret)), 0x80, "first word must be the bytes offset 0x80");
    }

    function testLiveVerifyRealSignature() public {
        bytes32 seed = bytes32(uint256(0xC01D11FE));
        bytes memory pk = _ffiKeygen(seed);
        bytes32 digest = keccak256("coldread-live-conformance");
        bytes memory msgBytes = _ffiPqMsg(digest);
        bytes memory sig = _ffiSign(seed, msgBytes);
        assertEq(sig.length, 4627, "ML-DSA-87 sig must be 4627 bytes");
        assertTrue(PqcLib.verify(pk, sig, msgBytes), "real precompile must accept a fresh real signature");
    }

    function testLiveVerifyRejectsTampered() public {
        bytes32 seed = bytes32(uint256(0xC01D11FE));
        bytes memory pk = _ffiKeygen(seed);
        bytes32 digest = keccak256("coldread-live-conformance");
        bytes memory msgBytes = _ffiPqMsg(digest);
        bytes memory sig = _ffiSign(seed, msgBytes);
        bytes memory tampered = _ffiPqMsg(keccak256("coldread-live-conformance-tampered"));
        assertFalse(PqcLib.verify(pk, sig, tampered), "real precompile must reject a tampered message");
        bytes memory wrongSig = _ffiSign(bytes32(uint256(0xDEAD)), msgBytes);
        assertFalse(PqcLib.verify(pk, wrongSig, msgBytes), "real precompile must reject a wrong-key signature");
    }
}
