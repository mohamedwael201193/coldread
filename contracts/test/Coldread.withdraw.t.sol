// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice Withdrawal timing against the shortlist and release (QCAI Stage 2
///         finding "race condition in application withdrawal"). Withdrawal is
///         open while the job is in Review and fewer than k panel members have
///         revealed scores. These tests pin down what that window can and
///         cannot change.
contract WithdrawRaceTest is Base {
    /// @dev Job 1, 12 applications, all 3 score commits made, nothing revealed.
    function _committedNotRevealed() internal {
        vm.roll(100);
        _createJob(1);
        _applyMany(1, 12);
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
    }

    function _revealAll() internal {
        _revealScore(1, 0);
        _revealScore(1, 1);
        _revealScore(1, 2);
        vm.roll(200);
    }

    /// An applicant outside the list withdraws after the blind commits and before
    /// the reveals. Signatures collected over the old applicant count are
    /// rejected; signatures over the new count commit the same shortlist and the
    /// release still works.
    function testWithdrawAfterScoreCommitsKeepsShortlistAndReleaseWorking() public {
        _committedNotRevealed();
        _withdraw(1, 1); // app 1 is not on the fixture shortlist (2, 5, 9)
        assertEq(cold.getJob(1).activeCount, 11);
        _revealAll();

        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        // The fixture signatures cover activeCount 12, which is now stale.
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            Coldread.BadSignature.selector
        );
        bytes32 root = _b32("shortlists/j1_full.scoresRoot");
        assertTrue(root != bytes32(0));

        // Signers sign the count they see (11). The mock accepts that exact digest.
        bytes32 digest = cold.digestShortlist(1, 11, keccak256(abi.encodePacked(appIds)), root, REVIEW_END);
        for (uint256 i; i < signerIdx.length; i++) {
            _allow(_bytes(_panelPkPath(signerIdx[i])), sigs[i], PqcLib.pqMessage(digest));
        }
        cold.commitShortlist(1, appIds, signerIdx, sigs, REVIEW_END);

        Coldread.Job memory job = cold.getJob(1);
        assertTrue(job.committed);
        assertEq(job.activeCount, 11);
        assertEq(job.shortlistCount, 3);
        assertEq(uint256(cold.getApp(_appId(1, 1)).status), uint256(Coldread.AppStatus.Withdrawn));
        assertEq(uint256(cold.getApp(appIds[0]).status), uint256(Coldread.AppStatus.Shortlisted));

        vm.roll(300);
        _release(1, 2);
        assertEq(uint256(cold.getApp(_appId(1, 2)).status), uint256(Coldread.AppStatus.Released));
    }

    /// A shortlisted-to-be applicant withdraws before the reveals. The shortlist
    /// that names them is refused before any signature is checked, so a withdrawn
    /// application can never be shortlisted or released.
    function testWithdrawnApplicantCannotBeShortlisted() public {
        _committedNotRevealed();
        _withdraw(1, 2); // app 2 is on the fixture shortlist
        _revealAll();
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)), Coldread.NotApplied.selector
        );
        assertFalse(cold.getJob(1).committed);
        assertEq(uint256(cold.getApp(_appId(1, 2)).status), uint256(Coldread.AppStatus.Withdrawn));
    }

    /// The last second of Review: a withdrawal is still accepted, but no
    /// shortlist can follow it (the job expires), so nothing breaks.
    function testWithdrawAtReviewDeadlineCannotFollowWithShortlist() public {
        _committedNotRevealed();
        vm.warp(REVIEW_END);
        _withdraw(1, 1);
        assertEq(uint256(cold.getApp(_appId(1, 1)).status), uint256(Coldread.AppStatus.Withdrawn));
        vm.warp(REVIEW_END + 1);
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Expired));
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END + 10)),
            Coldread.NotInReview.selector
        );
        // And one second later the same withdrawal is refused.
        string memory base = _applyPath(1, 3, "");
        _allowFixture(_appPkPath(3), string.concat(base, "withdrawSig"), _b32(string.concat(base, "withdrawDigest")));
        _expectRevertSel(
            abi.encodeCall(cold.withdraw, (_appId(1, 3), REVIEW_END, _bytes(string.concat(base, "withdrawSig")))),
            Coldread.NotInReview.selector
        );
    }

    /// Real residual: while fewer than k scores are revealed, one applicant can
    /// withdraw and push activeCount under minApplicants (the anonymity-set
    /// floor). The shortlist then cannot commit and the job expires. Mitigation:
    /// the panel reveals as soon as the commit window allows, which closes
    /// withdrawals; the employer can set minApplicants below the expected count.
    /// Contract not changed: the lock and the floor are both deliberate.
    function testWithdrawBelowMinApplicantsBlocksShortlist() public {
        vm.roll(100);
        _createJob(1);
        _applyMany(1, 6); // minApplicants is 6
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _withdraw(1, 1);
        assertEq(cold.getJob(1).activeCount, 5);
        _revealAll();
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_six");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            Coldread.NotEnoughApplicants.selector
        );
        vm.warp(REVIEW_END + 1);
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Expired));
    }
}
