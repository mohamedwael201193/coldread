// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import { Test, console } from "forge-std/Test.sol";

/// @notice Live precompile conformance on Diana (eth_call only — no funding,
/// no transaction is ever sent). A Foundry fork CANNOT test QoreChain's custom
/// precompiles: revm does not know 0x0a01/0x0a02, so on a fork they read as
/// empty accounts and every call returns empty/false (proven 2026-11-29: the
/// forked suite failed 4/5 while the direct RPC call returned the real
/// 2752-byte key status). So every precompile call here goes through
/// script/ffi/live-call.mjs, which performs a real eth_call against
/// https://evm-testnet.qore.host. The test asserts the live return data
/// satisfies exactly the layout PqcLib's strict decoder requires
/// (length 160 + 32*ceil(pkLen/32), bytes offset 0x80, algoId 1).
/// Run with: FOUNDRY_PROFILE=live forge test
/// Record the block + date in docs/PRECOMPILE_CONFORMANCE.md (G8).
contract LiveDianaTest is Test {
    address internal constant VERIFY = 0x0000000000000000000000000000000000000a01;
    address internal constant KEYS = 0x0000000000000000000000000000000000000a02;
    // Pocket Drop's real deployer — a known ML-DSA-87-registered account on
    // Diana. Read-only use: we only call pqcKeyStatus on it.
    address internal constant PD_DEPLOYER = 0x392f50b1955a827458A320205e19acf7C664f116;
    address internal constant NOBODY = 0x0000000000000000000000000000000000000001;

    /// @dev Real eth_call via the FFI bridge. Returns (success, returndata).
    function _liveCall(address to, bytes memory data) internal returns (bool success, bytes memory ret) {
        string[] memory argv = new string[](4);
        argv[0] = "node";
        argv[1] = "script/ffi/live-call.mjs";
        argv[2] = vm.toString(to);
        argv[3] = vm.toString(data);
        return abi.decode(vm.ffi(argv), (bool, bytes));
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

    function _keyStatus(address account)
        internal
        returns (bool success, bool registered, uint8 algoId, bytes memory pk, bool possessionProven, uint256 retLen)
    {
        bytes memory data = abi.encodeWithSignature("pqcKeyStatus(address)", account);
        bytes memory ret;
        (success, ret) = _liveCall(KEYS, data);
        retLen = ret.length;
        if (!success || ret.length < 160) return (success, false, 0, "", false, retLen);
        (registered, algoId, pk, possessionProven) =
            abi.decode(ret, (bool, uint8, bytes, bool));
    }

    function testLiveKeyStatusRegistered() public {
        (bool success, bool registered, uint8 algoId, bytes memory pk, bool pop, uint256 retLen) =
            _keyStatus(PD_DEPLOYER);
        console.log(string.concat("live keyStatus retLen=", vm.toString(retLen)));
        assertTrue(success, "live keyStatus eth_call failed");
        assertEq(retLen, 2752, "live keyStatus return must be 2752 bytes for a 2592-byte key");
        assertTrue(registered, "pocket-drop deployer must be registered on Diana");
        assertEq(algoId, 1, "ML-DSA-87 algoId must be 1");
        assertEq(pk.length, 2592, "ML-DSA-87 pk must be 2592 bytes");
        assertTrue(pop, "deployer key must be PoP-proven");
    }

    function testLiveKeyStatusUnregistered() public {
        (bool success, bool registered, uint8 algoId, bytes memory pk, bool pop, uint256 retLen) =
            _keyStatus(NOBODY);
        assertTrue(success, "live keyStatus eth_call failed");
        assertFalse(registered, "0x...0001 must not be registered");
        assertEq(algoId, 0, "unregistered account must report algoId 0");
        assertEq(pk.length, 0, "unregistered account must report an empty key");
        assertFalse(pop, "unregistered account must not be PoP-proven");
        retLen;
    }

    function testLiveKeyStatusRawLayout() public {
        // PqcLib's strict decoder reads the ABI tuple (bool, uint8, bytes,
        // bool): word 0 = registered, word 1 = algoId, word 2 = bytes offset
        // (must be 0x80), word 3 = possessionProven, then length + key data.
        // Total length must be exactly 160 + 32*ceil(pkLen/32).
        bytes memory data = abi.encodeWithSignature("pqcKeyStatus(address)", PD_DEPLOYER);
        (bool success, bytes memory ret) = _liveCall(KEYS, data);
        assertTrue(success, "live keyStatus eth_call failed");
        assertEq(ret.length, 2752, "raw keyStatus return must be 2752 bytes for a 2592-byte key");
        uint256 word0;
        uint256 word1;
        uint256 word2;
        uint256 word3;
        assembly ("memory-safe") {
            word0 := mload(add(ret, 32))
            word1 := mload(add(ret, 64))
            word2 := mload(add(ret, 96))
            word3 := mload(add(ret, 128))
        }
        assertEq(word0, 1, "word 0 must be registered=1");
        assertEq(word1, 1, "word 1 must be algoId=1");
        assertEq(word2, 0x80, "word 2 must be the bytes offset 0x80");
        assertEq(word3, 1, "word 3 must be possessionProven=1");
    }

    function _liveVerify(bytes memory pk, bytes memory sig, bytes memory msgBytes)
        internal
        returns (bool success, bool valid)
    {
        bytes memory data = abi.encodeWithSignature("pqcVerify(bytes,bytes,bytes)", pk, sig, msgBytes);
        bytes memory ret;
        (success, ret) = _liveCall(VERIFY, data);
        if (!success || ret.length != 32) return (success, false);
        valid = abi.decode(ret, (uint256)) == 1;
    }

    function testLiveVerifyRealSignature() public {
        bytes32 seed = bytes32(uint256(0xC01D11FE));
        bytes memory pk = _ffiKeygen(seed);
        bytes32 digest = keccak256("coldread-live-conformance");
        bytes memory msgBytes = _ffiPqMsg(digest);
        bytes memory sig = _ffiSign(seed, msgBytes);
        assertEq(sig.length, 4627, "ML-DSA-87 sig must be 4627 bytes");
        (bool success, bool valid) = _liveVerify(pk, sig, msgBytes);
        assertTrue(success, "live pqcVerify eth_call failed");
        assertTrue(valid, "real precompile must accept a fresh real signature");
    }

    function testLiveVerifyRejectsTampered() public {
        bytes32 seed = bytes32(uint256(0xC01D11FE));
        bytes memory pk = _ffiKeygen(seed);
        bytes32 digest = keccak256("coldread-live-conformance");
        bytes memory msgBytes = _ffiPqMsg(digest);
        bytes memory sig = _ffiSign(seed, msgBytes);
        bytes memory tampered = _ffiPqMsg(keccak256("coldread-live-conformance-tampered"));
        (, bool validTampered) = _liveVerify(pk, sig, tampered);
        assertFalse(validTampered, "real precompile must reject a tampered message");
        bytes memory wrongSig = _ffiSign(bytes32(uint256(0xDEAD)), msgBytes);
        (, bool validWrong) = _liveVerify(pk, wrongSig, msgBytes);
        assertFalse(validWrong, "real precompile must reject a wrong-key signature");
    }
}
