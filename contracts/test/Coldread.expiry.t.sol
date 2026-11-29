// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice markExpired() error paths and happy path (plan §5.3).
contract ExpiryTest is Base {
    function testMarkExpiredSuccess() public {
        _createJob(1);
        vm.warp(REVIEW_END + 1);
        cold.markExpired(1);
        assertTrue(cold.getJob(1).expiredMarked);
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Expired));
    }

    function testMarkExpiredUnknownJob() public {
        _expectRevertSel(abi.encodeCall(cold.markExpired, (99)), Coldread.UnknownJob.selector);
    }

    function testMarkExpiredNotExpired() public {
        _createJob(1);
        vm.warp(APPLY_END + 1); // still Review
        _expectRevertSel(abi.encodeCall(cold.markExpired, (1)), Coldread.NotExpired.selector);
    }

    function testMarkExpiredTwice() public {
        _createJob(1);
        vm.warp(REVIEW_END + 1);
        cold.markExpired(1);
        _expectRevertSel(abi.encodeCall(cold.markExpired, (1)), Coldread.AlreadyMarked.selector);
    }

    function testMarkExpiredAfterCommit() public {
        _job1Committed();
        vm.warp(REVIEW_END + 1); // past review, but the job is committed
        _expectRevertSel(abi.encodeCall(cold.markExpired, (1)), Coldread.NotExpired.selector);
    }

    function testMarkExpiredAfterRevealClosed() public {
        _job1Committed();
        vm.warp(cold.getJob(1).revealDeadline + 1); // RevealClosed, never Expired
        _expectRevertSel(abi.encodeCall(cold.markExpired, (1)), Coldread.NotExpired.selector);
    }
}
