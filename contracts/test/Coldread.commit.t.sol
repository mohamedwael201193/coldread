// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice commitShortlist error paths and happy paths (plan §5.3).
contract CommitTest is Base {
    /// @dev Job 1 in Review with all 3 scores committed and revealed.
    function _ready() internal {
        _createJob(1);
        _applyMany(1, 12);
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _revealScore(1, 0);
        _revealScore(1, 1);
        _revealScore(1, 2);
    }

    function testCommitShortlistSuccess() public {
        _ready();
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        cold.commitShortlist(1, appIds, signerIdx, sigs, REVIEW_END);
        Coldread.Job memory job = cold.getJob(1);
        assertTrue(job.committed);
        assertEq(job.shortlistCount, 3);
        assertEq(job.shortlistHash, keccak256(abi.encodePacked(appIds)));
        assertEq(job.revealDeadline, uint64(block.timestamp) + 3600);
        assertEq(uint256(cold.getApp(appIds[0]).status), uint256(Coldread.AppStatus.Shortlisted));
        assertEq(uint256(cold.getApp(appIds[1]).status), uint256(Coldread.AppStatus.Shortlisted));
        assertEq(uint256(cold.getApp(appIds[2]).status), uint256(Coldread.AppStatus.Shortlisted));
        // A non-shortlisted applicant stays Applied.
        assertEq(uint256(cold.getApp(_appId(1, 1)).status), uint256(Coldread.AppStatus.Applied));
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Committed));
    }

    function testCommitShortlistTwice() public {
        _job1Committed();
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            Coldread.AlreadyCommitted.selector
        );
    }

    function testCommitShortlistUnknownJob() public {
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (99, appIds, signerIdx, sigs, REVIEW_END)),
            Coldread.UnknownJob.selector
        );
    }

    function testCommitShortlistNotInReview() public {
        _createJob(1); // state Open
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            Coldread.NotInReview.selector
        );
    }

    function testCommitShortlistSigExpired() public {
        _ready();
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, T0)), Coldread.SigExpired.selector
        );
    }

    function testCommitShortlistNotEnoughApplicants() public {
        _createJob(1);
        _applyMany(1, 5); // minApplicants is 6
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _revealScore(1, 0);
        _revealScore(1, 1);
        _revealScore(1, 2);
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_six");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            Coldread.NotEnoughApplicants.selector
        );
    }

    function testCommitShortlistEmpty() public {
        _ready();
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, new bytes32[](0), new uint8[](0), new bytes[](0), REVIEW_END)),
            Coldread.ShortlistEmpty.selector
        );
    }

    function testCommitShortlistTooLarge() public {
        _ready();
        uint256[] memory idxs = new uint256[](4);
        idxs[0] = 1;
        idxs[1] = 2;
        idxs[2] = 3;
        idxs[3] = 4;
        bytes32[] memory appIds = _shortlistAppIds(1, idxs); // 4 > maxShortlist 3
        (,, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            Coldread.ShortlistTooLarge.selector
        );
    }

    function testCommitShortlistNotAscending() public {
        _ready();
        bytes32[] memory appIds = new bytes32[](2);
        appIds[0] = _appId(1, 1);
        appIds[1] = _appId(1, 2);
        if (uint256(appIds[0]) < uint256(appIds[1])) {
            (appIds[0], appIds[1]) = (appIds[1], appIds[0]); // force descending
        }
        (,, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            Coldread.NotAscending.selector
        );
    }

    function testCommitShortlistDuplicateAppIds() public {
        _ready();
        // Duplicate at the END, ids sorted ascending first: with the
        // mutated `<` check the duplicate (equal, not less) must NOT
        // revert, so the call proceeds to a signature failure and this
        // test fails. (An earlier version put the duplicate in the middle
        // with a smaller third id, and the mutated check fired at i=2
        // for the wrong reason, so the mutation survived.)
        bytes32 a = _appId(1, 1);
        bytes32 b = _appId(1, 2);
        if (uint256(a) > uint256(b)) (a, b) = (b, a); // a < b
        bytes32[] memory appIds = new bytes32[](3);
        appIds[0] = a;
        appIds[1] = b;
        appIds[2] = b; // duplicate: must revert NotAscending
        (,, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            Coldread.NotAscending.selector
        );
    }

    function testCommitShortlistNotJobApp() public {
        _ready();
        bytes32[] memory appIds = new bytes32[](1);
        appIds[0] = bytes32(uint256(0x1234)); // no such application
        (,, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)), Coldread.NotJobApp.selector
        );
    }

    function testCommitShortlistNotApplied() public {
        _createJob(1);
        _applyMany(1, 12);
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _withdraw(1, 2); // app 2 is in the j1_full shortlist; withdraw while fewer than k scores are revealed
        _revealScore(1, 0);
        _revealScore(1, 1);
        _revealScore(1, 2);
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)), Coldread.NotApplied.selector
        );
    }

    function testCommitShortlistNotEnoughScores() public {
        _createJob(1);
        _applyMany(1, 12);
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1); // commitCount 2 == k, so the reveal can open
        vm.warp(COMMIT_END + 1); // window ended
        _revealScore(1, 0); // revealCount 1 < k=2
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            Coldread.NotEnoughScores.selector
        );
    }

    function testCommitShortlistNotEnoughSigners() public {
        _ready();
        (, bytes32[] memory appIds,, bytes[] memory sigs) = _shortlistParts("j1_full");
        uint8[] memory signerIdx = new uint8[](1);
        signerIdx[0] = 0;
        bytes[] memory one = new bytes[](1);
        one[0] = sigs[0];
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, one, REVIEW_END)),
            Coldread.NotEnoughSigners.selector
        );
    }

    function testCommitShortlistSignerNotAscending() public {
        _ready();
        (, bytes32[] memory appIds,, bytes[] memory sigs) = _shortlistParts("j1_full");
        uint8[] memory signerIdx = new uint8[](2);
        signerIdx[0] = 1;
        signerIdx[1] = 0;
        bytes[] memory two = new bytes[](2);
        two[0] = sigs[1];
        two[1] = sigs[0];
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, two, REVIEW_END)),
            Coldread.SignerNotAscending.selector
        );
    }

    function testCommitShortlistNotPanelMember() public {
        _ready();
        (, bytes32[] memory appIds,, bytes[] memory sigs) = _shortlistParts("j1_full");
        uint8[] memory signerIdx = new uint8[](2);
        signerIdx[0] = 0;
        signerIdx[1] = 3; // n is 3
        bytes[] memory two = new bytes[](2);
        two[0] = sigs[0];
        two[1] = sigs[1];
        _expectRevertSel(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, two, REVIEW_END)),
            Coldread.NotPanelMember.selector
        );
    }

    function testCommitShortlistScoresNotRevealed() public {
        _createJob(1);
        _applyMany(1, 12);
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _revealScore(1, 0);
        _revealScore(1, 1); // member 2 committed but did not reveal
        (, bytes32[] memory appIds,, bytes[] memory sigs) = _shortlistParts("j1_full");
        uint8[] memory signerIdx = new uint8[](2);
        signerIdx[0] = 0;
        signerIdx[1] = 2;
        bytes[] memory two = new bytes[](2);
        two[0] = sigs[0];
        two[1] = sigs[1];
        _expectRevert(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, two, REVIEW_END)),
            abi.encodeWithSelector(Coldread.ScoresNotRevealed.selector, _panelAddr(2))
        );
    }

    function testCommitShortlistBadSignature() public {
        _ready();
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        sigs[0] = _bytes("forgeries.shortlistOutsider.sig"); // outsider's signature
        _expectRevert(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }

    function testCommitShortlistRotatedKey() public {
        _ready();
        // A signature from the panel member's ROTATED key: the contract pins
        // the key registered at job creation, so the rotated key fails.
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts("j1_full");
        sigs[0] = _bytes("forgeries.shortlistRotated.sig");
        _expectRevert(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }

    function testCommitShortlistSignerSet02() public {
        _ready();
        _commitShortlistFixture("j1_full_02");
        assertTrue(cold.getJob(1).committed);
    }

    function testCommitShortlistSignerSet12() public {
        _ready();
        _commitShortlistFixture("j1_full_12");
        assertTrue(cold.getJob(1).committed);
    }

    function testCommitShortlistSixApplicants() public {
        // activeCount == minApplicants == 6 is exactly enough.
        _createJob(1);
        _applyMany(1, 6);
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _revealScore(1, 0);
        _revealScore(1, 1);
        _revealScore(1, 2);
        _commitShortlistFixture("j1_six");
        assertEq(cold.getJob(1).shortlistCount, 3);
    }
}
