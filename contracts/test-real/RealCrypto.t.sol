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
