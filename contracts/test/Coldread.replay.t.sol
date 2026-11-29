// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice Cross-action replay and domain separation: a signature valid for
///         one action/job/chain/contract must fail everywhere else (plan §5.3).
contract ReplayTest is Base {
    function testReplayApplySigOnWithdraw() public {
        _createJob(1);
        _apply(1, 1);
        string memory base = _applyPath(1, 1, "");
        // Register the apply signature for its OWN digest, then present it
        // as a withdraw signature: the withdraw digest differs, so the
        // (mock) precompile must not accept it.
        _allow(
            _bytes(_appPkPath(1)),
            _bytes(string.concat(base, "applySig")),
            PqcLib.pqMessage(_b32(string.concat(base, "applyDigest")))
        );
        _expectRevert(
            abi.encodeCall(cold.withdraw, (_appId(1, 1), REVIEW_END, _bytes(string.concat(base, "applySig")))),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _appAddr(1))
        );
    }

    function testReplayWithdrawSigOnRelease() public {
        _job1Committed();
        string memory base = _applyPath(1, 2, "");
        _allow(
            _bytes(_appPkPath(2)),
            _bytes(string.concat(base, "withdrawSig")),
            PqcLib.pqMessage(_b32(string.concat(base, "withdrawDigest")))
        );
        _expectRevert(
            abi.encodeCall(
                cold.release,
                (
                    _appId(1, 2),
                    _bytes(string.concat(base, "envelope")),
                    T0 + 20000,
                    _bytes(string.concat(base, "withdrawSig"))
                )
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _appAddr(2))
        );
    }

    function testReplayCreateSigOnJob1() public {
        // Job 2's employer signature (registered for job 2's OWN digest)
        // presented when creating job 1: nonce + paramsHash differ, so the
        // precompile must reject it. (The forgery file's .digest field is
        // the target digest, not the signed one — registering that would
        // make the mock accept, which is not what the real precompile does.)
        _allow(
            _bytes("actors/employer.pk"),
            _bytes("forgeries.createJob2SigOnJob1.sig"),
            PqcLib.pqMessage(_b32("jobs/job2.createDigest"))
        );
        _expectRevert(
            abi.encodeCall(cold.createJob, (_jobParams(1), _meta(1), _bytes("forgeries.createJob2SigOnJob1.sig"))),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _addr("actors/employer.address"))
        );
    }

    function testReplayShortlistSigAcrossJobs() public {
        // Set up job 2 fully (6 applies = its minApplicants, n=5, k=3),
        // then present job 1's shortlist signatures.
        _createJob(1);
        _createJob(2);
        _applyMany(2, 6);
        vm.warp(APPLY_END + 1);
        _commitScore(2, 0);
        _commitScore(2, 1);
        _commitScore(2, 2);
        _commitScore(2, 3);
        _commitScore(2, 4);
        _revealScore(2, 0);
        _revealScore(2, 1);
        _revealScore(2, 2);
        _revealScore(2, 3);
        _revealScore(2, 4);
        // Job 1's shortlist sigs (registered for job 1's digest) used for job 2.
        // Job 2's k is 3, so pad to 3 signers; member 0's check fails first.
        (,, uint8[] memory signerIdx2, bytes[] memory sigs2) = _shortlistParts("j1_full");
        uint8[] memory signerIdx = new uint8[](3);
        signerIdx[0] = signerIdx2[0];
        signerIdx[1] = signerIdx2[1];
        signerIdx[2] = 2;
        bytes[] memory sigs = new bytes[](3);
        sigs[0] = sigs2[0];
        sigs[1] = sigs2[1];
        sigs[2] = sigs2[0];
        // appIds must belong to job 2 for the call to reach signature checks.
        uint256[] memory idxs = new uint256[](3);
        idxs[0] = 1;
        idxs[1] = 2;
        idxs[2] = 3;
        bytes32[] memory appIds2 = _shortlistAppIds(2, idxs);
        _expectRevert(
            abi.encodeCall(cold.commitShortlist, (2, appIds2, signerIdx, sigs, REVIEW_END)),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }

    function testWrongChainId() public {
        // The fixtures were signed for chain 9800. On any other chain the
        // contract computes a different digest and the signature must fail.
        vm.chainId(1234);
        _expectRevert(
            abi.encodeCall(cold.createJob, (_jobParams(1), _meta(1), _bytes("jobs/job1.createSig"))),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _addr("actors/employer.address"))
        );
    }

    function testWrongContractAddress() public {
        // Deploy a second instance at a fresh address: the fixture
        // signatures bind the fixed test address, so they must fail there.
        // All fixture reads happen BEFORE vm.expectRevert (a cheatcode call
        // between the expectation and the target call breaks it).
        Coldread other = new Coldread();
        assertTrue(address(other) != address(cold));
        string memory base = "jobs/job1";
        _allowFixture(
            "actors/employer.pk", string.concat(base, ".createSig"), _b32(string.concat(base, ".createDigest"))
        );
        Coldread.JobParams memory p = _jobParams(1);
        bytes memory meta = _meta(1);
        bytes memory sig = _bytes(string.concat(base, ".createSig"));
        address employer = _addr("actors/employer.address");
        vm.expectRevert(abi.encodeWithSelector(Coldread.BadSignature.selector, employer));
        other.createJob(p, meta, sig);
    }

    function testScoreCommitSigOnOtherMember() public {
        _job1Review(6);
        // Member 1's commit signature presented as member 0's: the digest
        // binds memberIdx and the member address.
        _allow(
            _bytes("actors/panel1.pk"),
            _bytes("scores/j1_m1.commitSig"),
            PqcLib.pqMessage(_b32("scores/j1_m1.commitDigest"))
        );
        _expectRevert(
            abi.encodeCall(
                cold.commitScores, (1, 0, _b32("scores/j1_m0.commitHash"), COMMIT_END, _bytes("scores/j1_m1.commitSig"))
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }

    function testAckSigWrongApp() public {
        _job1Committed();
        _release(1, 2);
        _release(1, 5);
        // Member 0's ack for app 2 presented as an ack for app 5.
        _allow(
            _bytes("actors/panel0.pk"),
            _bytes("acks/j1_a2_s0_true.ackSig"),
            PqcLib.pqMessage(_b32("acks/j1_a2_s0_true.ackDigest"))
        );
        _expectRevert(
            abi.encodeCall(cold.ackRelease, (_appId(1, 5), 0, true, T0 + 30000, _bytes("acks/j1_a2_s0_true.ackSig"))),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }
}
