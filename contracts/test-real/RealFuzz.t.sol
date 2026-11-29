// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./RealPqcHarness.sol";

/// @notice Real-crypto fuzz (plan §6.2.5): the shortlist-subset property
///         with REAL ML-DSA-87 signatures (fresh FFI signatures over each
///         fuzzed digest, verified by the real verifier).
/// @dev BOUND ON PURPOSE: every signature check spawns Node (~2s per
///      verify, ~1s per sign, measured 2026-11-29). A single run rebuilds
///      the job (10 verifies) and signs + verifies the shortlist, so 5 runs
///      is ~2 minutes. The mock fuzz suite (100 runs default, 10,000 in ci)
///      is the high-volume layer; this suite proves the same property holds
///      with real crypto. Run with FOUNDRY_PROFILE=realcrypto.
contract RealFuzzTest is RealBase {
    /// forge-config: realcrypto.fuzz.runs = 5
    function testRealFuzzShortlistSubsets(uint16 appMask, uint8 signerMask) public {
        _job1RevealedReal();
        uint256 appBits = uint256(appMask) % 64; // first 6 applicants
        uint256 signerBits = uint256(signerMask) % 8; // 3 panel bits

        uint256[] memory appIdxs = new uint256[](6);
        uint256 nApps;
        for (uint256 i; i < 6; i++) {
            if ((appBits >> i) & 1 == 1) appIdxs[nApps++] = i + 1;
        }
        uint8[] memory signerIdx = new uint8[](3);
        uint256 nSigners;
        for (uint256 i; i < 3; i++) {
            if ((signerBits >> i) & 1 == 1) signerIdx[nSigners++] = uint8(i);
        }

        bytes32[] memory appIds = new bytes32[](nApps);
        {
            uint256[] memory slice = new uint256[](nApps);
            for (uint256 i; i < nApps; i++) slice[i] = appIdxs[i];
            appIds = _shortlistAppIds(1, slice);
        }

        if (nApps == 0) {
            _expectRevertSel(
                abi.encodeCall(cold.commitShortlist, (1, appIds, new uint8[](0), new bytes[](0), REVIEW_END)),
                Coldread.ShortlistEmpty.selector
            );
            return;
        }
        if (nApps > 3) {
            (, , uint8[] memory sIdx, bytes[] memory sSigs) = _shortlistParts("j1_full");
            _expectRevertSel(
                abi.encodeCall(cold.commitShortlist, (1, appIds, sIdx, sSigs, REVIEW_END)),
                Coldread.ShortlistTooLarge.selector
            );
            return;
        }
        if (nSigners < 2) {
            bytes[] memory sigs = new bytes[](nSigners);
            uint8[] memory sIdx = new uint8[](nSigners);
            for (uint256 i; i < nSigners; i++) {
                sIdx[i] = signerIdx[i];
                sigs[i] = _bytes("shortlists/j1_full.sigs[0]");
            }
            _expectRevertSel(
                abi.encodeCall(cold.commitShortlist, (1, appIds, sIdx, sigs, REVIEW_END)),
                Coldread.NotEnoughSigners.selector
            );
            return;
        }

        // Success path: sign the exact digest with each signer's REAL key.
        (, bytes32[] memory docs) = cold.scoreStatus(1);
        bytes32 scoresRoot = keccak256(abi.encode(docs));
        bytes32 digest =
            cold.digestShortlist(1, 6, keccak256(abi.encodePacked(appIds)), scoresRoot, REVIEW_END);
        uint8[] memory sIdx = new uint8[](nSigners);
        bytes[] memory sigs = new bytes[](nSigners);
        for (uint256 i; i < nSigners; i++) {
            sIdx[i] = signerIdx[i];
            string memory name = string.concat("panel-", vm.toString(uint256(signerIdx[i]) + 1));
            sigs[i] = _ffiSign(name, PqcLib.pqMessage(digest));
        }
        cold.commitShortlist(1, appIds, sIdx, sigs, REVIEW_END);
        assertTrue(cold.getJob(1).committed);
        assertEq(cold.getJob(1).shortlistCount, nApps);
    }

    /// forge-config: realcrypto.fuzz.runs = 50
    function testRealFuzzTimestamps(uint64 t) public {
        // No signatures involved: cheap even under the real profile.
        _createJob(1);
        t = uint64(bound(t, T0, REVIEW_END + 86400));
        vm.warp(t);
        if (t <= APPLY_END) {
            assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Open));
        } else if (t <= REVIEW_END) {
            assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Review));
        } else {
            assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Expired));
        }
    }

    /// @dev Revealed-but-uncommitted job with 6 applies (the lean setup:
    ///      1 create + 6 apply + 3 commit verifies).
    function _job1RevealedReal() internal returns (uint64 jobId) {
        vm.roll(100);
        jobId = _createJob(1);
        _applyMany(1, 6);
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _revealScore(1, 0);
        _revealScore(1, 1);
        _revealScore(1, 2);
        vm.roll(200);
    }
}
