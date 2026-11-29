// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice The contract's own digest views must reproduce every digest the
///         Node fixture generator computed with viem. This is the parity
///         proof between the TypeScript digest library and the contract.
contract DigestVectorsTest is Base {
    function testDigestCreateParity() public view {
        Coldread.JobParams memory p = _jobParams(1);
        bytes32 paramsHash = cold.paramsHashOf(p);
        assertEq(paramsHash, _b32("jobs/job1.paramsHash"));
        assertEq(cold.digestCreate(p.employer, p.nonce, p.sigDeadline, paramsHash), _b32("jobs/job1.createDigest"));
        Coldread.JobParams memory p2 = _jobParams(2);
        assertEq(cold.paramsHashOf(p2), _b32("jobs/job2.paramsHash"));
        assertEq(
            cold.digestCreate(p2.employer, p2.nonce, p2.sigDeadline, _b32("jobs/job2.paramsHash")),
            _b32("jobs/job2.createDigest")
        );
    }

    function testDigestApplyParity() public view {
        assertEq(
            cold.digestApply(
                1,
                _appAddr(1),
                _b32(_applyPath(1, 1, "skillsHash")),
                _b32(_applyPath(1, 1, "identityHash")),
                _b32(_applyPath(1, 1, "kCommit")),
                APPLY_END
            ),
            _b32(_applyPath(1, 1, "applyDigest"))
        );
    }

    function testDigestWithdrawParity() public view {
        assertEq(cold.digestWithdraw(_appId(1, 1), REVIEW_END), _b32(_applyPath(1, 1, "withdrawDigest")));
    }

    function testDigestScoreCommitParity() public view {
        assertEq(
            cold.digestScoreCommit(1, 0, _panelAddr(0), _b32("scores/j1_m0.commitHash"), COMMIT_END),
            _b32("scores/j1_m0.commitDigest")
        );
    }

    function testScoreCommitHashParity() public view {
        assertEq(
            cold.scoreCommitHashOf(1, 0, _b32("scores/j1_m0.docHash"), _b32("scores/j1_m0.salt")),
            _b32("scores/j1_m0.commitHash")
        );
    }

    function testDigestShortlistParity() public view {
        bytes32[] memory ids = _shortlistAppIds(1, _shortlistAppIdxs("j1_full"));
        assertEq(
            cold.digestShortlist(
                1, 12, keccak256(abi.encodePacked(ids)), _b32("shortlists/j1_full.scoresRoot"), REVIEW_END
            ),
            _b32("shortlists/j1_full.shortDigest")
        );
    }

    function testDigestReleaseParity() public view {
        assertEq(
            cold.digestRelease(
                _appId(1, 2), _b32(_applyPath(1, 2, "kCommit")), _b32(_applyPath(1, 2, "envHash")), T0 + 20000
            ),
            _b32(_applyPath(1, 2, "releaseDigest"))
        );
    }

    function testDigestAckParity() public view {
        assertEq(
            cold.digestAck(_appId(1, 2), _b32(_applyPath(1, 2, "envHash")), 0, true, T0 + 30000),
            _b32("acks/j1_a2_s0_true.ackDigest")
        );
    }

    function _shortlistAppIdxs(string memory key) internal view returns (uint256[] memory idxs) {
        string memory base = string.concat("shortlists/", key);
        idxs = _uintArray(string.concat(base, ".appIdxs"));
    }

    function testPqMessageLayout() public pure {
        bytes memory m = PqcLib.pqMessage(bytes32(uint256(0xabcd)));
        assertEq(
            string(m),
            "qorechain-msg-v1|qorechain-diana|0x000000000000000000000000000000000000000000000000000000000000abcd"
        );
    }
}
