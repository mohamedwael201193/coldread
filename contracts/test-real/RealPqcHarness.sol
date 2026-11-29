// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "../test/Base.t.sol";

/// @dev The ffi cheatcode, declared `view` so the harness can be reached
///      through the `staticcall` PqcLib makes.
interface VmFfi {
    function ffi(string[] calldata cmd) external view returns (bytes memory);
    function toString(bytes calldata) external pure returns (string memory);
}

/// @notice Test-only stand-in for the pqcVerify precompile (0x0a01) that runs
///         the REAL ML-DSA-87 algorithm.
/// @dev Every call shells out (vm.ffi) to script/ffi/mldsa.mjs, which
///      verifies with qorechain/pqc AND qorechain/qoresign and exits 2 if
///      they disagree. No accept list, no keccak table, no "return true":
///      any signature the real algorithm rejects is rejected here. Input
///      sizes are passed through unchanged, so a truncated or oversized key
///      or signature reaches the real verifier exactly as the contract sent
///      it. Each call spawns Node (~2s), so the real-crypto suites are
///      small and bounded on purpose (see test-real/).
/// @dev `allow` is a deliberate no-op: the shared Base helpers register
///      fixture triples through it, and the real verifier must not revert
///      on that call. It grants nothing — verification is pure real crypto.
contract RealPqcVerify {
    VmFfi internal constant VM = VmFfi(address(uint160(uint256(keccak256("hevm cheat code")))));

    function pqcVerify(bytes calldata pk, bytes calldata sig, bytes calldata message)
        external
        view
        returns (bool)
    {
        string[] memory cmd = new string[](6);
        cmd[0] = "node";
        cmd[1] = "script/ffi/mldsa.mjs";
        cmd[2] = "verify";
        cmd[3] = VM.toString(pk);
        cmd[4] = VM.toString(sig);
        cmd[5] = VM.toString(message);
        return abi.decode(VM.ffi(cmd), (bool));
    }

    function allow(bytes calldata, bytes calldata, bytes calldata) external pure {}
}

/// @notice Base for the real-crypto suites: the real FFI verifier is etched
///         at 0x0a01, the mock key registry stays at 0x0a02 (it only stores
///         which keys are registered; the live suite tests the real 0x0a02).
///         Fixture actors' seeds are re-derivable: sha256("coldread-fixture/<name>").
contract RealBase is Base {
    function _etchVerifier() internal override {
        RealPqcVerify verifier = new RealPqcVerify();
        vm.etch(VERIFY, address(verifier).code);
    }

    /// @dev Sign `message` with an actor's real secret key (re-derived from
    ///      its fixture seed) through the FFI script. The script refuses to
    ///      print a signature the second library rejects.
    function _ffiSign(string memory actorName, bytes memory message) internal returns (bytes memory sig) {
        return _ffiSignSeed(sha256(abi.encodePacked("coldread-fixture/", actorName)), message);
    }

    /// @dev Sign with an explicit 32-byte seed (for fresh keys, not fixtures).
    function _ffiSignSeed(bytes32 seed, bytes memory message) internal returns (bytes memory sig) {
        // The message is passed as hex of its raw bytes; the script unhexes
        // it back before signing (same bytes the fixtures were signed over).
        string[] memory cmd = new string[](5);
        cmd[0] = "node";
        cmd[1] = "script/ffi/mldsa.mjs";
        cmd[2] = "sign";
        cmd[3] = vm.toString(abi.encodePacked(seed));
        cmd[4] = vm.toString(message);
        sig = abi.decode(vm.ffi(cmd), (bytes));
    }

    /// @dev Fresh public key for a fixture actor (re-derived from its seed).
    function _ffiKeygen(string memory actorName) internal returns (bytes memory pk) {
        return _ffiKeygenSeed(sha256(abi.encodePacked("coldread-fixture/", actorName)));
    }

    /// @dev Public key for an explicit 32-byte seed.
    function _ffiKeygenSeed(bytes32 seed) internal returns (bytes memory pk) {
        string[] memory cmd = new string[](4);
        cmd[0] = "node";
        cmd[1] = "script/ffi/mldsa.mjs";
        cmd[2] = "keygen";
        cmd[3] = vm.toString(abi.encodePacked(seed));
        pk = abi.decode(vm.ffi(cmd), (bytes));
    }

    /// @dev Verify through the FFI script directly (both libraries must agree).
    function _ffiVerify(bytes memory pk, bytes memory sig, bytes memory message) internal returns (bool) {
        string[] memory cmd = new string[](6);
        cmd[0] = "node";
        cmd[1] = "script/ffi/mldsa.mjs";
        cmd[2] = "verify";
        cmd[3] = vm.toString(pk);
        cmd[4] = vm.toString(sig);
        cmd[5] = vm.toString(message);
        return abi.decode(vm.ffi(cmd), (bool));
    }
}
