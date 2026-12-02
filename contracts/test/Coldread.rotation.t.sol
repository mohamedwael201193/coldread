// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice Key rotation on x/pqc (MsgRotatePQCKey) after a job pinned the panel's keys. Mirrors the live
///         job 26 run (evidence/rotation-pin.json at the repo root) with the mock precompiles: the seat stays tied to the key
///         hash pinned at creation, so neither the new registry key nor the retired key can act for it.
contract RotationTest is Base {
    function _rotate(address account, bytes memory newPk) internal {
        _setKey(account, newPk);
    }

    function _otherKey(bytes1 tag) internal pure returns (bytes memory k) {
        k = new bytes(2592);
        k[0] = tag;
        k[1] = 0x52;
    }

    function _commitArgs(uint256 m) internal view returns (bytes32 h, bytes memory sig) {
        string memory base = string.concat("scores/j1_m", vm.toString(m));
        h = _b32(string.concat(base, ".commitHash"));
        sig = _bytes(string.concat(base, ".commitSig"));
    }

    function _digest(uint256 m) internal view returns (bytes32) {
        return _b32(string.concat("scores/j1_m", vm.toString(m), ".commitDigest"));
    }

    /// The retired key A signs a valid commit for its seat: refused, because x/pqc no longer holds A.
    function testRetiredKeyCannotCommitAfterRotation() public {
        _job1Review(6);
        _rotate(_panelAddr(0), _otherKey(0x01));
        _allowFixture(_panelPkPath(0), "scores/j1_m0.commitSig", _digest(0));
        (bytes32 h, bytes memory sig) = _commitArgs(0);
        vm.expectRevert(abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0)));
        cold.commitScores(1, 0, h, COMMIT_END, sig);
        assertEq(cold.getJob(1).commitCount, 0);
    }

    /// The new key B, which x/pqc now holds, signs for the seat: refused, because the job pinned A's hash.
    function testNewRegistryKeyCannotTakeThePinnedSeat() public {
        _job1Review(6);
        bytes memory pkB = _otherKey(0x02);
        _rotate(_panelAddr(0), pkB);
        (bytes32 h, bytes memory sig) = _commitArgs(0);
        _allow(pkB, sig, PqcLib.pqMessage(_digest(0))); // B's signature would verify
        vm.expectRevert(abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0)));
        cold.commitScores(1, 0, h, COMMIT_END, sig);
    }

    /// One member's rotation does not touch the others: members 1 and 2 still commit.
    function testOtherMembersUnaffectedByOneRotation() public {
        _job1Review(6);
        _rotate(_panelAddr(0), _otherKey(0x03));
        _commitScore(1, 1);
        _commitScore(1, 2);
        assertEq(cold.getJob(1).commitCount, 2);
    }

    /// Rotating back to the pinned key makes the seat usable again: the pin is on the key, not the account.
    function testRotatingBackToThePinnedKeyRestoresTheSeat() public {
        _job1Review(6);
        address m0 = _panelAddr(0);
        _rotate(m0, _otherKey(0x04));
        _rotate(m0, _bytes(_panelPkPath(0)));
        _commitScore(1, 0);
        assertEq(cold.getJob(1).commitCount, 1);
    }

    /// Whatever key x/pqc holds for the member after a rotation, a commit signed by the pinned key is refused.
    function testFuzzAnyOtherRegistryKeyBlocksThePinnedSeat(bytes32 salt) public {
        _job1Review(6);
        bytes memory k = _otherKey(0x05);
        for (uint256 i = 0; i < 32; i++) k[i + 2] = salt[i];
        _rotate(_panelAddr(0), k);
        _allowFixture(_panelPkPath(0), "scores/j1_m0.commitSig", _digest(0));
        (bytes32 h, bytes memory sig) = _commitArgs(0);
        vm.expectRevert(abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0)));
        cold.commitScores(1, 0, h, COMMIT_END, sig);
    }


    /// One member rotates mid-job; the other two (k = 2 of 3) still commit, reveal and sign the shortlist,
    /// once the commit window ends, so the job completes without the closed seat (contracts/KNOWN_ISSUES.md).
    function testJobCompletesWithoutTheRotatedSeat() public {
        vm.roll(100);
        _createJob(1);
        _applyMany(1, 12);
        vm.warp(APPLY_END + 1);
        _rotate(_panelAddr(2), _otherKey(0x06));
        _commitScore(1, 0);
        _commitScore(1, 1);
        // The closed seat cannot commit, so reveals wait for the commit window to end.
        vm.expectRevert(Coldread.RevealNotOpen.selector);
        cold.revealScores(1, 0, _bytes("scores/j1_m0.doc"), _b32("scores/j1_m0.salt"));
        vm.warp(COMMIT_END + 1);
        _revealScore(1, 0);
        _revealScore(1, 1);
        vm.roll(200);
        _commitShortlistFixture("j1_two_reveal");
        assertTrue(cold.getJob(1).committed);
        assertEq(cold.getJob(1).revealCount, 2);
    }


    /// The employer rotates its x/pqc key after the shortlist: its release acknowledgement, signed with the
    /// retired key, is refused (the job pinned the employer's key hash at creation, the registry moved on).
    function testEmployerAckRefusedAfterEmployerRotation() public {
        _job1Committed();
        _release(1, 2);
        address employer = _addr("actors/employer.address");
        _rotate(employer, _otherKey(0x07));
        string memory base = "acks/j1_a2_s3_true";
        _allowFixture("actors/employer.pk", string.concat(base, ".ackSig"), _b32(string.concat(base, ".ackDigest")));
        vm.expectRevert(abi.encodeWithSelector(Coldread.BadSignature.selector, employer));
        cold.ackRelease(_appId(1, 2), 3, true, T0 + 30000, _bytes(string.concat(base, ".ackSig")));
        assertEq(cold.acks(_appId(1, 2), 3), 0);
    }


    /// A panel member rotating after the release blocks only that member's acknowledgement.
    function testPanelRotationAfterReleaseBlocksOnlyThatAck() public {
        _job1Committed();
        _release(1, 2);
        _rotate(_panelAddr(1), _otherKey(0x08));
        string memory base = "acks/j1_a2_s1_true";
        _allowFixture(_panelPkPath(1), string.concat(base, ".ackSig"), _b32(string.concat(base, ".ackDigest")));
        vm.expectRevert(abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(1)));
        cold.ackRelease(_appId(1, 2), 1, true, T0 + 30000, _bytes(string.concat(base, ".ackSig")));
        _ack(1, 2, 0, true);
        _ack(1, 2, 2, true);
        assertEq(cold.acks(_appId(1, 2), 0), 1);
        assertEq(cold.acks(_appId(1, 2), 2), 1);
        assertEq(cold.acks(_appId(1, 2), 1), 0);
    }
}
