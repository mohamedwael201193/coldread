// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./RealPqcHarness.sol";

/// @notice Real-crypto lifecycle (plan §6.2.5): the full job flow with
///         REAL ML-DSA-87 verification through vm.ffi (two independent
///         libraries, exit 2 on disagreement). The fixture signatures are
///         genuine ML-DSA-87 signatures, so they verify here; the mock's
///         allow-list is a no-op in this profile and grants nothing.
/// @dev Each signature check spawns Node (~2s), so this suite is small on
///      purpose: one lean lifecycle (6 applies), one fresh-key job, and
///      three rejection proofs. Run with FOUNDRY_PROFILE=realcrypto.
contract RealCryptoTest is RealBase {
    /// @dev Lean lifecycle: 6 applies (the minimum), j1_six shortlist.
    function testLifecycleReal() public {
        vm.roll(100);
        _createJob(1);
        _applyMany(1, 6);
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _revealScore(1, 0);
        _revealScore(1, 1);
        _revealScore(1, 2);
        vm.roll(200);
        _commitShortlistFixture("j1_six");
        Coldread.Job memory job = cold.getJob(1);
        assertTrue(job.committed);
        assertEq(job.shortlistCount, 3);
        vm.roll(300);
        _release(1, 2);
        assertEq(uint256(cold.getApp(_appId(1, 2)).status), uint256(Coldread.AppStatus.Released));
        (uint64 appliedBlock, uint64 committedBlock, uint64 releasedBlock, bool ok) =
            cold.orderingProof(_appId(1, 2));
        assertTrue(appliedBlock < committedBlock && committedBlock < releasedBlock && ok);
        _ack(1, 2, 0, true);
        _ack(1, 2, 3, true);
        assertEq(cold.acks(_appId(1, 2), 0), 1);
        assertEq(cold.acks(_appId(1, 2), 3), 1);
    }

    function testFreshKeyCreate() public {
        // A brand-new employer key (never in the fixtures) creates a job:
        // keygen + sign + verify all through real ML-DSA-87.
        bytes32 seed = sha256("coldread-real/fresh-employer");
        bytes memory freshPk = _ffiKeygenSeed(seed);
        assertEq(freshPk.length, 2592);
        address freshEmployer = address(0x000000000000000000000000000000000000e002);
        _setKey(freshEmployer, freshPk);
        Coldread.JobParams memory p = _jobParams(1);
        p.employer = freshEmployer;
        p.sigDeadline = REVIEW_END;
        bytes32 paramsHash = cold.paramsHashOf(p);
        bytes32 digest = cold.digestCreate(freshEmployer, 0, REVIEW_END, paramsHash);
        bytes memory sig = _ffiSignSeed(seed, PqcLib.pqMessage(digest));
        assertEq(sig.length, 4627);
        uint64 id = cold.createJob(p, _meta(1), sig);
        assertEq(id, 1);
        assertEq(cold.getJob(1).employer, freshEmployer);
    }

    function testRealRejectsWrongSig() public {
        _createJob(1);
        // Applicant 2's signature presented for applicant 1's application:
        // the real verifier (not a triple table) must reject it.
        string memory base = _applyPath(1, 1, "");
        _expectRevert(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(1),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    uint64(_uint("jobs/job1.applyDeadline")),
                    _bytes("applies/j1_a2.applySig")
                )
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _appAddr(1))
        );
    }

    function testRealRejectsTamperedMessage() public {
        _createJob(1);
        // Flip one byte of the skills envelope: the signed digest no longer
        // matches, so the real verifier must reject the original signature.
        string memory base = _applyPath(1, 1, "");
        bytes memory env = _bytes(string.concat(base, "skillsEnvelope"));
        env[0] = bytes1(uint8(env[0]) ^ 0x01);
        _expectRevert(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(1),
                    env,
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    uint64(_uint("jobs/job1.applyDeadline")),
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _appAddr(1))
        );
    }

    /// @dev Accept-all mutation (M00) must fail each of these: every one
    ///      reaches PqcLib.verify with a bad signature and expects the
    ///      revert. Together with the two tests above this suite has 12
    ///      contract-level negative proofs (plan §6.2.5 needs >= 10).
    function testRealRejectsWrongWithdrawSig() public {
        _createJob(1);
        _apply(1, 1);
        // Applicant 2's apply signature presented as applicant 1's
        // withdraw signature: valid ML-DSA-87, wrong message.
        _expectRevert(
            abi.encodeCall(cold.withdraw, (_appId(1, 1), REVIEW_END, _bytes("applies/j1_a2.applySig"))),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _appAddr(1))
        );
    }

    function testRealRejectsWrongScoreCommitSig() public {
        _createJob(1);
        _applyMany(1, 6);
        vm.warp(APPLY_END + 1);
        // Member 1's commit signature presented for member 0's commit.
        uint64 deadline = uint64(_uint("jobs/job1.applyDeadline"))
            + uint64(_uint("jobs/job1.scoreCommitWindow"));
        _expectRevert(
            abi.encodeCall(
                cold.commitScores,
                (1, 0, _b32("scores/j1_m0.commitHash"), deadline, _bytes("scores/j1_m1.commitSig"))
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }

    function testRealRejectsWrongShortlistSig() public {
        _job1Revealed();
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) =
            _shortlistParts("j1_full");
        // Member 1's signature presented as member 0's (the digest binds
        // the signer index, so the swap must fail verification).
        sigs[0] = sigs[1];
        _expectRevert(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }

    function testRealRejectsWrongReleaseSig() public {
        _job1Committed();
        // Applicant 1's release signature presented for applicant 2's release.
        _expectRevert(
            abi.encodeCall(
                cold.release,
                (
                    _appId(1, 2),
                    _bytes("applies/j1_a2.envelope"),
                    T0 + 20000,
                    _bytes("applies/j1_a1.releaseSig")
                )
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _appAddr(2))
        );
    }

    function testRealRejectsWrongAckSig() public {
        _job1Committed();
        _release(1, 2);
        // Member 1's ack signature presented for member 0's ack.
        _expectRevert(
            abi.encodeCall(
                cold.ackRelease,
                (_appId(1, 2), 0, true, T0 + 30000, _bytes("acks/j1_a2_s1_true.ackSig"))
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }

    function testRealRejectsWrongEmployerAckSig() public {
        _job1Committed();
        _release(1, 2);
        // Member 0's ack signature presented for the employer's ack
        // (signerIdx == n): verified against the employer's key, must fail.
        _expectRevert(
            abi.encodeCall(
                cold.ackRelease,
                (_appId(1, 2), 3, true, T0 + 30000, _bytes("acks/j1_a2_s0_true.ackSig"))
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _addr("actors/employer.address"))
        );
    }

    function testRealRejectsOutsiderApplySig() public {
        _createJob(1);
        // The outsider's signature over the apply digest, presented for
        // applicant 1: verified against applicant 1's registered key.
        string memory base = _applyPath(1, 1, "");
        _expectRevert(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(1),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    uint64(_uint("jobs/job1.applyDeadline")),
                    _bytes("forgeries.applyOutsider.sig")
                )
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _appAddr(1))
        );
    }

    function testRealRejectsOutsiderScoreCommitSig() public {
        _createJob(1);
        _applyMany(1, 6);
        vm.warp(APPLY_END + 1);
        // The outsider's signature over the score-commit digest, presented
        // for member 0's commit.
        uint64 deadline = uint64(_uint("jobs/job1.applyDeadline"))
            + uint64(_uint("jobs/job1.scoreCommitWindow"));
        _expectRevert(
            abi.encodeCall(
                cold.commitScores,
                (1, 0, _b32("scores/j1_m0.commitHash"), deadline, _bytes("forgeries.scoreCommitOutsider.sig"))
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }

    function testRealRejectsOutsiderShortlistSig() public {
        _job1Revealed();
        (, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) =
            _shortlistParts("j1_full");
        // The outsider's signature over the shortlist digest, presented as
        // member 0's signature.
        sigs[0] = _bytes("forgeries.shortlistOutsider.sig");
        _expectRevert(
            abi.encodeCall(cold.commitShortlist, (1, appIds, signerIdx, sigs, REVIEW_END)),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }

    function testRealRejectsJob2SigOnJob1() public {
        // Job 2's create signature presented for job 1's parameters: the
        // signed digest is job 2's, the contract verifies job 1's.
        Coldread.JobParams memory p = _jobParams(1);
        _expectRevert(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("forgeries.createJob2SigOnJob1.sig"))),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _addr("actors/employer.address"))
        );
    }

    function testRealVerifyDirect() public {
        RealPqcVerify verifier = RealPqcVerify(VERIFY);
        bytes memory pk = _bytes("actors/employer.pk");
        bytes memory goodSig = _bytes("jobs/job1.createSig");
        bytes memory message = PqcLib.pqMessage(_b32("jobs/job1.createDigest"));
        assertTrue(verifier.pqcVerify(pk, goodSig, message));
        // Wrong signature for the same message.
        assertFalse(verifier.pqcVerify(pk, _bytes("jobs/job2.createSig"), message));
        // Wrong-length public key: the libraries throw, the script returns false.
        assertFalse(verifier.pqcVerify(new bytes(100), goodSig, message));
        // Garbage signature of the right length.
        assertFalse(verifier.pqcVerify(pk, new bytes(4627), message));
    }
}
