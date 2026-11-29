// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice Fuzz tests (plan §6.2.3): envelope/ciphertext sizes at boundaries,
///         random deadline orderings, random shortlist subsets, random signer
///         index sets, random timestamps, random score commit/reveal orderings.
/// @dev Full-lifecycle fuzz tests are bounded with forge-config (each run
///      rebuilds the job + 12 applies + 3 commits + 3 reveals): 100 runs
///      default, 1000 in ci. Cheap tests run the full default/ci counts.
contract FuzzTest is Base {
    /// forge-config: default.fuzz.runs = 100
    /// forge-config: ci.fuzz.runs = 1000
    function testFuzzShortlistSubsets(uint16 appMask, uint8 signerMask) public {
        _job1Revealed();
        uint256 appBits = uint256(appMask) % 4096; // 12 applicant bits
        uint256 signerBits = uint256(signerMask) % 8; // 3 panel bits

        uint256[] memory appIdxs = new uint256[](12);
        uint256 nApps;
        for (uint256 i; i < 12; i++) {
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
            for (uint256 i; i < nApps; i++) {
                slice[i] = appIdxs[i];
            }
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
            (,, uint8[] memory sIdx, bytes[] memory sSigs) = _shortlistParts("j1_full");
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

        // Success path: sign the exact digest the contract will compute.
        (, bytes32[] memory docs) = cold.scoreStatus(1);
        bytes32 scoresRoot = keccak256(abi.encode(docs));
        bytes32 digest = cold.digestShortlist(1, 12, keccak256(abi.encodePacked(appIds)), scoresRoot, REVIEW_END);
        (,,, bytes[] memory fixtureSigs) = _shortlistParts("j1_full");
        uint8[] memory sIdx = new uint8[](nSigners);
        bytes[] memory sigs = new bytes[](nSigners);
        for (uint256 i; i < nSigners; i++) {
            sIdx[i] = signerIdx[i];
            sigs[i] = fixtureSigs[i % 2];
            _allow(_bytes(_panelPkPath(signerIdx[i])), sigs[i], PqcLib.pqMessage(digest));
        }
        cold.commitShortlist(1, appIds, sIdx, sigs, REVIEW_END);
        assertTrue(cold.getJob(1).committed);
        assertEq(cold.getJob(1).shortlistCount, nApps);
    }

    /// forge-config: default.fuzz.runs = 100
    /// forge-config: ci.fuzz.runs = 1000
    function testFuzzRevealOrdering(uint8 seed) public {
        _createJob(1);
        _applyMany(1, 6);
        vm.warp(APPLY_END + 1);
        // Two independent permutations of [0,1,2]: commit order and reveal order.
        uint8[3] memory commitOrder = _permute(seed);
        uint8[3] memory revealOrder = _permute(uint8((uint256(seed) * 37 + 11) % 256));
        for (uint256 i; i < 3; i++) {
            _commitScore(1, commitOrder[i]);
        }
        for (uint256 i; i < 3; i++) {
            _revealScore(1, revealOrder[i]);
        }
        assertEq(cold.getJob(1).commitCount, 3);
        assertEq(cold.getJob(1).revealCount, 3);
        (, bytes32[] memory docs) = cold.scoreStatus(1);
        for (uint256 i; i < 3; i++) {
            assertEq(docs[i], _b32(string.concat("scores/j1_m", vm.toString(i), ".docHash")));
        }
    }

    function _permute(uint8 seed) internal pure returns (uint8[3] memory order) {
        order = [uint8(0), uint8(1), uint8(2)];
        // Fisher-Yates with seed-derived swaps (deterministic, no vm).
        uint8 j = seed % 3;
        (order[2], order[j]) = (order[j], order[2]);
        j = uint8(seed / 3) % 2;
        (order[1], order[j]) = (order[j], order[1]);
    }

    function testFuzzStateTimestamps(uint64 t) public {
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

    /// forge-config: default.fuzz.runs = 200
    /// forge-config: ci.fuzz.runs = 2000
    function testFuzzScoreCommitWindow(uint64 t) public {
        _createJob(1);
        _applyMany(1, 6);
        t = uint64(bound(t, T0, REVIEW_END + 3600));
        vm.warp(t);
        bytes memory callData = abi.encodeCall(
            cold.commitScores, (1, 0, _b32("scores/j1_m0.commitHash"), COMMIT_END, _bytes("scores/j1_m0.commitSig"))
        );
        if (t <= APPLY_END) {
            _expectRevertSel(callData, Coldread.NotInReview.selector);
        } else if (t <= COMMIT_END) {
            _commitScore(1, 0);
            assertEq(cold.getJob(1).commitCount, 1);
        } else if (t <= REVIEW_END) {
            _expectRevertSel(callData, Coldread.CommitWindowClosed.selector);
        } else {
            _expectRevertSel(callData, Coldread.NotInReview.selector);
        }
    }

    /// forge-config: default.fuzz.runs = 200
    /// forge-config: ci.fuzz.runs = 2000
    function testFuzzWithdrawTiming(uint64 t) public {
        _createJob(1);
        _apply(1, 1);
        t = uint64(bound(t, T0, REVIEW_END + 3600));
        vm.warp(t);
        string memory base = _applyPath(1, 1, "");
        bytes memory callData =
            abi.encodeCall(cold.withdraw, (_appId(1, 1), REVIEW_END, _bytes(string.concat(base, "withdrawSig"))));
        if (t <= REVIEW_END) {
            _allowFixture(
                _appPkPath(1), string.concat(base, "withdrawSig"), _b32(string.concat(base, "withdrawDigest"))
            );
            cold.withdraw(_appId(1, 1), REVIEW_END, _bytes(string.concat(base, "withdrawSig")));
            assertEq(uint256(cold.getApp(_appId(1, 1)).status), uint256(Coldread.AppStatus.Withdrawn));
        } else {
            _expectRevertSel(callData, Coldread.NotInReview.selector);
        }
    }

    function testFuzzDeadlineOrdering(uint64 applyOff, uint64 commitWin, uint64 reviewOff, uint64 revealWin) public {
        applyOff = uint64(bound(applyOff, 0, 7200));
        commitWin = uint64(bound(commitWin, 0, 7200));
        reviewOff = uint64(bound(reviewOff, 3600, 14400));
        revealWin = uint64(bound(revealWin, 0, 40 days));
        Coldread.JobParams memory p = _jobParams(1);
        p.applyDeadline = T0 + applyOff;
        p.scoreCommitWindow = commitWin;
        p.reviewDeadline = T0 + reviewOff;
        p.revealWindow = revealWin;
        bool changed = applyOff != 3600 || commitWin != 3600 || reviewOff != 10800 || revealWin != 3600;
        bool valid = p.applyDeadline >= T0 + 60 && commitWin >= 60
            && uint256(p.applyDeadline) + uint256(commitWin) + 60 <= p.reviewDeadline && revealWin >= 60
            && revealWin <= 30 days;
        bytes memory sig = _bytes("jobs/job1.createSig");
        if (!valid) {
            _expectRevertSel(abi.encodeCall(cold.createJob, (p, _meta(1), sig)), Coldread.BadDeadlines.selector);
        } else if (!changed) {
            uint64 id = cold.createJob(p, _meta(1), sig);
            assertEq(id, 1);
        } else {
            // Valid deadlines but changed params: the digest differs from
            // the signed one, so the signature check must fail.
            _expectRevert(
                abi.encodeCall(cold.createJob, (p, _meta(1), sig)),
                abi.encodeWithSelector(Coldread.BadSignature.selector, _addr("actors/employer.address"))
            );
        }
    }

    function testFuzzApplyEnvelopeSizes(uint256 envLen, uint256 idLen) public {
        _createJob(1);
        envLen = bound(envLen, 0, 20000);
        idLen = bound(idLen, 0, 12000);
        bytes memory env = new bytes(envLen);
        bytes memory idCt = new bytes(idLen);
        bytes memory callData = abi.encodeCall(
            cold.submitApplication,
            (
                1,
                _appAddr(1),
                env,
                idCt,
                _b32("applies/j1_a1.kCommit"),
                uint64(_uint("jobs/job1.applyDeadline")),
                _bytes("applies/j1_a1.applySig")
            )
        );
        if (envLen < 56 + 3 * 1632 || envLen > 16 * 1024) {
            _expectRevert(callData, abi.encodeWithSelector(Coldread.BadSize.selector, uint8(1)));
        } else if (idLen < 64 || idLen > 10 * 1024) {
            _expectRevert(callData, abi.encodeWithSelector(Coldread.BadSize.selector, uint8(2)));
        } else {
            // Sizes valid but the hashes differ from the signed ones.
            _expectRevert(callData, abi.encodeWithSelector(Coldread.BadSignature.selector, _appAddr(1)));
        }
    }

    /// forge-config: default.fuzz.runs = 100
    /// forge-config: ci.fuzz.runs = 1000
    function testFuzzReleaseEnvelopeSizes(uint256 envLen) public {
        _job1Committed();
        envLen = bound(envLen, 0, 20000);
        bytes memory env = new bytes(envLen);
        string memory base = _applyPath(1, 2, "");
        bytes memory callData =
            abi.encodeCall(cold.release, (_appId(1, 2), env, T0 + 20000, _bytes(string.concat(base, "releaseSig"))));
        if (envLen < 56 + 4 * 1632 || envLen > 14 * 1024) {
            _expectRevert(callData, abi.encodeWithSelector(Coldread.BadSize.selector, uint8(6)));
        } else {
            // Size valid but the envelope hash differs from the signed one.
            _expectRevert(callData, abi.encodeWithSelector(Coldread.BadSignature.selector, _appAddr(2)));
        }
    }
}
