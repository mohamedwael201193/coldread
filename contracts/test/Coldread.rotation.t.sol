// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice Key rotation on x/pqc (MsgRotatePQCKey) after a job pinned the panel's keys. Mirrors the live
///         job 26 run (evidence/rotation-pin.json) with the mock precompiles: the seat stays tied to the key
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
}
