// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "../test/Coldread.invariant.t.sol";
import "./RealPqcHarness.sol";

/// @notice Real-crypto invariants (plan §6.2.5): the same I1–I12 checks and
///         handler as the mock suite, but every signature check runs the
///         REAL ML-DSA-87 verifier through vm.ffi.
/// @dev BOUND ON PURPOSE: each verify spawns Node (~2s, measured
///      2026-11-29), so 4 runs x depth 10. The mock suite (64 x 30 default,
///      256 x 50 in ci) is the high-volume layer. Run with
///      FOUNDRY_PROFILE=realcrypto.
///
/// forge-config: realcrypto.invariant.runs = 4
/// forge-config: realcrypto.invariant.depth = 10
contract RealInvariantTest is InvariantTest {
    function _etchVerifier() internal override {
        RealPqcVerify verifier = new RealPqcVerify();
        vm.etch(VERIFY, address(verifier).code);
    }
}
