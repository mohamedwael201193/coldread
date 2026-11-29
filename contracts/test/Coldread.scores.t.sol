// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice commitScores / revealScores error paths and happy paths (plan §5.3).
contract ScoresTest is Base {
    function testCommitScoreSuccess() public {
        _job1Review(6);
        _commitScore(1, 0);
        assertEq(cold.getJob(1).commitCount, 1);
        (bytes32[] memory commits, bytes32[] memory docs) = cold.scoreStatus(1);
        assertEq(commits[0], _b32("scores/j1_m0.commitHash"));
        assertEq(docs[0], bytes32(0));
    }

    function testCommitScoreAllMembers() public {
        _job1Review(6);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        assertEq(cold.getJob(1).commitCount, 3);
    }

    function testCommitScoreAtWindowBoundary() public {
        _job1Review(6);
        vm.warp(COMMIT_END); // t == applyDeadline + scoreCommitWindow is still open
        _commitScore(1, 0);
        assertEq(cold.getJob(1).commitCount, 1);
    }

    function testCommitScoreUnknownJob() public {
        _expectRevertSel(
            abi.encodeCall(
                cold.commitScores,
                (99, 0, _b32("scores/j1_m0.commitHash"), COMMIT_END, _bytes("scores/j1_m0.commitSig"))
            ),
            Coldread.UnknownJob.selector
        );
    }

    function testCommitScoreNotInReview() public {
        _createJob(1); // state Open: apply window still running
        _expectRevertSel(
            abi.encodeCall(
                cold.commitScores, (1, 0, _b32("scores/j1_m0.commitHash"), COMMIT_END, _bytes("scores/j1_m0.commitSig"))
            ),
            Coldread.NotInReview.selector
        );
    }

    function testCommitScoreAfterWindow() public {
        _job1Review(6);
        vm.warp(COMMIT_END + 1);
        _expectRevertSel(
            abi.encodeCall(
                cold.commitScores, (1, 0, _b32("scores/j1_m0.commitHash"), COMMIT_END, _bytes("scores/j1_m0.commitSig"))
            ),
            Coldread.CommitWindowClosed.selector
        );
    }

    function testCommitScoreNotPanelMember() public {
        _job1Review(6);
        _expectRevertSel(
            abi.encodeCall(
                cold.commitScores, (1, 3, _b32("scores/j1_m0.commitHash"), COMMIT_END, _bytes("scores/j1_m0.commitSig"))
            ),
            Coldread.NotPanelMember.selector
        );
    }

    function testCommitScoreZeroHash() public {
        _job1Review(6);
        _expectRevert(
            abi.encodeCall(cold.commitScores, (1, 0, bytes32(0), COMMIT_END, _bytes("scores/j1_m0.commitSig"))),
            abi.encodeWithSelector(Coldread.BadSize.selector, uint8(4))
        );
    }

    function testCommitScoreTwice() public {
        _job1Review(6);
        _commitScore(1, 0);
        _expectRevertSel(
            abi.encodeCall(
                cold.commitScores, (1, 0, _b32("scores/j1_m0.commitHash"), COMMIT_END, _bytes("scores/j1_m0.commitSig"))
            ),
            Coldread.AlreadyCommittedScores.selector
        );
    }

    function testCommitScoreSigExpired() public {
        _job1Review(6);
        // sigDeadline T0 is already past; the SigExpired check fires before signature verification.
        _expectRevertSel(
            abi.encodeCall(
                cold.commitScores, (1, 0, _b32("scores/j1_m0.commitHash"), T0, _bytes("scores/j1_m0.commitSig"))
            ),
            Coldread.SigExpired.selector
        );
    }

    function testCommitScoreBadSignature() public {
        _job1Review(6);
        // Outsider's signature over the real commit digest: the mock only
        // allows the member's own triple, so verification fails.
        _allow(
            _bytes("actors/outsider.pk"),
            _bytes("forgeries.scoreCommitOutsider.sig"),
            PqcLib.pqMessage(_b32("scores/j1_m0.commitDigest"))
        );
        _expectRevert(
            abi.encodeCall(
                cold.commitScores,
                (1, 0, _b32("scores/j1_m0.commitHash"), COMMIT_END, _bytes("forgeries.scoreCommitOutsider.sig"))
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }

    function testCommitScoreWrongMemberSig() public {
        _job1Review(6);
        // Member 1's signature presented as member 0's: the digest binds memberIdx 0.
        _allow(
            _bytes("actors/panel1.pk"),
            _bytes("scores/j1_m1.commitSig"),
            PqcLib.pqMessage(_b32("scores/j1_m0.commitDigest"))
        );
        _expectRevert(
            abi.encodeCall(
                cold.commitScores, (1, 0, _b32("scores/j1_m0.commitHash"), COMMIT_END, _bytes("scores/j1_m1.commitSig"))
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }

    function testRevealScoreSuccess() public {
        _job1Review(6);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _revealScore(1, 0);
        assertEq(cold.getJob(1).revealCount, 1);
        (bytes32[] memory commits, bytes32[] memory docs) = cold.scoreStatus(1);
        assertEq(commits[0], _b32("scores/j1_m0.commitHash"));
        assertEq(docs[0], _b32("scores/j1_m0.docHash"));
    }

    function testRevealScoreAllMembers() public {
        _job1Review(6);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _revealScore(1, 0);
        _revealScore(1, 1);
        _revealScore(1, 2);
        assertEq(cold.getJob(1).revealCount, 3);
    }

    function testRevealScoreNoCommit() public {
        _job1Review(6);
        _expectRevertSel(
            abi.encodeCall(cold.revealScores, (1, 0, _bytes("scores/j1_m0.doc"), _b32("scores/j1_m0.salt"))),
            Coldread.NoCommit.selector
        );
    }

    function testRevealScoreUnknownJob() public {
        _expectRevertSel(
            abi.encodeCall(cold.revealScores, (99, 0, _bytes("scores/j1_m0.doc"), _b32("scores/j1_m0.salt"))),
            Coldread.UnknownJob.selector
        );
    }

    function testRevealScoreNotPanelMember() public {
        _job1Review(6);
        _commitScore(1, 0);
        _expectRevertSel(
            abi.encodeCall(cold.revealScores, (1, 3, _bytes("scores/j1_m0.doc"), _b32("scores/j1_m0.salt"))),
            Coldread.NotPanelMember.selector
        );
    }

    function testRevealScoreNotOpenPartialCommit() public {
        _job1Review(6);
        _commitScore(1, 0); // 1 of 3 committed, window still open
        _expectRevertSel(
            abi.encodeCall(cold.revealScores, (1, 0, _bytes("scores/j1_m0.doc"), _b32("scores/j1_m0.salt"))),
            Coldread.RevealNotOpen.selector
        );
    }

    function testRevealScoreWindowEndedWithK() public {
        _job1Review(6);
        _commitScore(1, 0);
        _commitScore(1, 1); // k=2 committed, third member silent
        vm.warp(COMMIT_END + 1);
        _revealScore(1, 0);
        _revealScore(1, 1);
        assertEq(cold.getJob(1).revealCount, 2);
    }

    function testRevealScoreWindowEndedBelowK() public {
        _job1Review(6);
        _commitScore(1, 0); // only 1 < k=2
        vm.warp(COMMIT_END + 1);
        _expectRevertSel(
            abi.encodeCall(cold.revealScores, (1, 0, _bytes("scores/j1_m0.doc"), _b32("scores/j1_m0.salt"))),
            Coldread.RevealNotOpen.selector
        );
    }

    function testRevealScoreAlreadyRevealed() public {
        _job1Review(6);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _revealScore(1, 0);
        _expectRevertSel(
            abi.encodeCall(cold.revealScores, (1, 0, _bytes("scores/j1_m0.doc"), _b32("scores/j1_m0.salt"))),
            Coldread.ScoresAlreadyRevealed.selector
        );
    }

    function testRevealScoreMismatch() public {
        _job1Review(6);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        // Tampered doc: hash no longer matches the commitment.
        bytes memory doc = _bytes("scores/j1_m0.doc");
        doc[0] = bytes1(uint8(doc[0]) ^ 0x01);
        _expectRevertSel(
            abi.encodeCall(cold.revealScores, (1, 0, doc, _b32("scores/j1_m0.salt"))), Coldread.CommitMismatch.selector
        );
    }

    function testRevealScoreWrongSalt() public {
        _job1Review(6);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _expectRevertSel(
            abi.encodeCall(cold.revealScores, (1, 0, _bytes("scores/j1_m0.doc"), bytes32(uint256(1)))),
            Coldread.CommitMismatch.selector
        );
    }

    function testRevealScoreDocTooLarge() public {
        _job1Review(6);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        bytes memory big = new bytes(32 * 1024 + 1);
        _expectRevert(
            abi.encodeCall(cold.revealScores, (1, 0, big, _b32("scores/j1_m0.salt"))),
            abi.encodeWithSelector(Coldread.BadSize.selector, uint8(5))
        );
    }
}
