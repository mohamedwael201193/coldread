// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice View functions: stateOf, neverRevealable, orderingProof, panelOf,
///         scoreStatus, jobAppIds, precompiles, getJob/getApp (plan §5.3).
contract ViewsTest is Base {
    function testStateOfNone() public view {
        assertEq(uint256(cold.stateOf(99)), uint256(Coldread.JobState.None));
    }

    function testStateOfTransitions() public {
        _createJob(1);
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Open));
        vm.warp(APPLY_END);
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Open));
        vm.warp(APPLY_END + 1);
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Review));
        vm.warp(REVIEW_END);
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Review));
        vm.warp(REVIEW_END + 1);
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Expired));
    }

    function testStateOfCommittedAndRevealClosed() public {
        _job1Committed();
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Committed));
        vm.warp(cold.getJob(1).revealDeadline);
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Committed));
        vm.warp(cold.getJob(1).revealDeadline + 1);
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.RevealClosed));
    }

    function testNeverRevealableNone() public view {
        (bool revealable, uint8 reason) = cold.neverRevealable(bytes32(uint256(0x7777)));
        assertFalse(revealable);
        assertEq(reason, 0);
    }

    function testNeverRevealableApplied() public {
        _createJob(1);
        bytes32 appId = _apply(1, 1);
        (bool revealable, uint8 reason) = cold.neverRevealable(appId);
        assertFalse(revealable);
        assertEq(reason, 0);
    }

    function testNeverRevealableWithdrawn() public {
        _createJob(1);
        bytes32 appId = _apply(1, 1);
        _withdraw(1, 1);
        (bool revealable, uint8 reason) = cold.neverRevealable(appId);
        assertTrue(revealable);
        assertEq(reason, 2);
    }

    function testNeverRevealableRejected() public {
        _job1Committed();
        // App 1 applied but was not shortlisted: it can never be released.
        (bool revealable, uint8 reason) = cold.neverRevealable(_appId(1, 1));
        assertTrue(revealable);
        assertEq(reason, 1);
    }

    function testNeverRevealableExpired() public {
        _createJob(1);
        _apply(1, 1);
        vm.warp(REVIEW_END + 1); // job expired, never committed
        (bool revealable, uint8 reason) = cold.neverRevealable(_appId(1, 1));
        assertTrue(revealable);
        assertEq(reason, 3);
    }

    function testNeverRevealableLapsed() public {
        _job1Committed();
        vm.warp(cold.getJob(1).revealDeadline + 1); // shortlist window lapsed
        (bool revealable, uint8 reason) = cold.neverRevealable(_appId(1, 2));
        assertTrue(revealable);
        assertEq(reason, 4);
    }

    function testNeverRevealableReleased() public {
        _job1Committed();
        _release(1, 2);
        (bool revealable, uint8 reason) = cold.neverRevealable(_appId(1, 2));
        assertFalse(revealable);
        assertEq(reason, 0);
    }

    function testOrderingProofUnreleased() public {
        _job1Committed();
        (uint64 appliedBlock, uint64 committedBlock, uint64 releasedBlock, bool ok) =
            cold.orderingProof(_appId(1, 2));
        assertGt(appliedBlock, 0);
        assertGt(committedBlock, appliedBlock);
        assertEq(releasedBlock, 0);
        assertFalse(ok);
    }

    function testPanelOf() public {
        _createJob(1);
        (address[] memory panel, bytes32[] memory pkHash, bytes32[] memory kemHash) = cold.panelOf(1);
        assertEq(panel.length, 3);
        assertEq(panel[0], _panelAddr(0));
        assertEq(panel[1], _panelAddr(1));
        assertEq(panel[2], _panelAddr(2));
        assertEq(pkHash[0], keccak256(_bytes("actors/panel0.pk")));
        assertEq(kemHash[0], _b32("jobs/job1.panelKemHash[0]"));
    }

    function testJobAppIdsPagination() public {
        _createJob(1);
        _applyMany(1, 12);
        assertEq(cold.jobAppIds(1, 0, 5).length, 5);
        assertEq(cold.jobAppIds(1, 5, 5).length, 5);
        assertEq(cold.jobAppIds(1, 10, 5).length, 2);
        assertEq(cold.jobAppIds(1, 12, 5).length, 0);
        assertEq(cold.jobAppIds(1, 0, 100).length, 12);
        assertEq(cold.jobAppIds(1, 3, 2)[0], _appId(1, 4));
        assertEq(cold.jobAppIds(1, 3, 2)[1], _appId(1, 5));
    }

    function testGetJobFields() public {
        _createJob(1);
        Coldread.Job memory job = cold.getJob(1);
        assertEq(job.employer, _addr("actors/employer.address"));
        assertEq(job.n, 3);
        assertEq(job.k, 2);
        assertEq(job.minApplicants, 6);
        assertEq(job.maxShortlist, 3);
        assertEq(job.applyDeadline, APPLY_END);
        assertEq(job.reviewDeadline, REVIEW_END);
        assertEq(job.activeCount, 0);
        assertFalse(job.committed);
        assertFalse(job.expiredMarked);
    }

    function testGetAppFields() public {
        _createJob(1);
        bytes32 appId = _apply(1, 1);
        Coldread.App memory app = cold.getApp(appId);
        assertEq(app.jobId, 1);
        assertEq(app.applicant, _appAddr(1));
        assertEq(uint256(app.status), uint256(Coldread.AppStatus.Applied));
        assertEq(app.skillsHash, _b32("applies/j1_a1.skillsHash"));
        assertEq(app.identityHash, _b32("applies/j1_a1.identityHash"));
        assertEq(app.kCommit, _b32("applies/j1_a1.kCommit"));
        assertGt(app.appliedBlock, 0);
        assertEq(app.envHash, bytes32(0));
    }

    function testPrecompiles() public view {
        (address v, address k) = cold.precompiles();
        assertEq(v, address(0x0000000000000000000000000000000000000a01));
        assertEq(k, address(0x0000000000000000000000000000000000000a02));
    }

    function testScoreStatusEmpty() public {
        _createJob(1);
        (bytes32[] memory commits, bytes32[] memory docs) = cold.scoreStatus(1);
        assertEq(commits.length, 3);
        assertEq(docs.length, 3);
        assertEq(commits[0], bytes32(0));
        assertEq(docs[0], bytes32(0));
    }
}
