// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

contract ApplyTest is Base {
    function testApplySuccess() public {
        _createJob(1);
        bytes32 appId = _apply(1, 1);
        assertEq(appId, _appId(1, 1));
        Coldread.App memory app = cold.getApp(appId);
        assertEq(app.applicant, _appAddr(1));
        assertEq(app.jobId, 1);
        assertEq(app.skillsHash, _b32(_applyPath(1, 1, "skillsHash")));
        assertEq(app.identityHash, _b32(_applyPath(1, 1, "identityHash")));
        assertEq(app.kCommit, _b32(_applyPath(1, 1, "kCommit")));
        assertEq(uint256(app.status), uint256(Coldread.AppStatus.Applied));
        Coldread.Job memory job = cold.getJob(1);
        assertEq(job.applicationCount, 1);
        assertEq(job.activeCount, 1);
        bytes32[] memory ids = cold.jobAppIds(1, 0, 10);
        assertEq(ids.length, 1);
        assertEq(ids[0], appId);
    }

    function testApplyReplayReverts() public {
        _createJob(1);
        _apply(1, 1);
        string memory base = _applyPath(1, 1, "");
        _expectRevertSel(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(1),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            Coldread.AlreadyApplied.selector
        );
    }

    function testApplyAfterDeadline() public {
        _createJob(1);
        vm.warp(APPLY_END + 1);
        string memory base = _applyPath(1, 1, "");
        _expectRevertSel(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(1),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            Coldread.NotOpen.selector
        );
    }

    function testApplyAtDeadlineBoundary() public {
        _createJob(1);
        vm.warp(APPLY_END); // t == applyDeadline is still Open (inclusive)
        _apply(1, 1);
        assertEq(cold.getJob(1).applicationCount, 1);
    }

    function testApplyByEmployer() public {
        _createJob(1);
        string memory base = _applyPath(1, 1, "");
        _expectRevertSel(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _addr("actors/employer.address"),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            Coldread.ApplicantIsPanelOrEmployer.selector
        );
    }

    function testApplyByPanelMember() public {
        _createJob(1);
        string memory base = _applyPath(1, 1, "");
        _expectRevertSel(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _panelAddr(0),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            Coldread.ApplicantIsPanelOrEmployer.selector
        );
    }

    function testApplyTooManyApplications() public {
        _createJob(1); // consumes employer nonce 0
        _createJob(2); // consumes employer nonce 1; job 3's fixture nonce is 2
        _createJob(3); // maxApplications = 6, on-chain id 3
        _applyMany(3, 6);
        string memory base = _applyPath(3, 7, "");
        _allowFixture(_appPkPath(7), string.concat(base, "applySig"), _b32(string.concat(base, "applyDigest")));
        _expectRevertSel(
            abi.encodeCall(
                cold.submitApplication,
                (
                    3,
                    _appAddr(7),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            Coldread.TooManyApplications.selector
        );
    }

    function testApplySkillsEnvelopeTooSmall() public {
        _createJob(1);
        string memory base = _applyPath(1, 1, "");
        bytes memory shortEnv = new bytes(100);
        _expectRevert(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(1),
                    shortEnv,
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            abi.encodeWithSelector(Coldread.BadSize.selector, uint8(1))
        );
    }

    function testApplySkillsEnvelopeTooLarge() public {
        _createJob(1);
        string memory base = _applyPath(1, 1, "");
        bytes memory bigEnv = new bytes(16 * 1024 + 1);
        _expectRevert(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(1),
                    bigEnv,
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            abi.encodeWithSelector(Coldread.BadSize.selector, uint8(1))
        );
    }

    function testApplyIdentityCtTooSmall() public {
        _createJob(1);
        string memory base = _applyPath(1, 1, "");
        _expectRevert(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(1),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    new bytes(63),
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            abi.encodeWithSelector(Coldread.BadSize.selector, uint8(2))
        );
    }

    function testApplyZeroKCommit() public {
        _createJob(1);
        string memory base = _applyPath(1, 1, "");
        _expectRevert(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(1),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    bytes32(0),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            abi.encodeWithSelector(Coldread.BadSize.selector, uint8(3))
        );
    }

    function testApplyUnregisteredKey() public {
        _createJob(1);
        address fresh = address(0x1234);
        string memory base = _applyPath(1, 1, "");
        _expectRevert(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    fresh,
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            abi.encodeWithSelector(Coldread.KeyNotUsable.selector, fresh, uint8(2))
        );
    }

    function testApplyLegacyPoPFalseKey() public {
        _createJob(1);
        MockPqcKeys(KEYS).setKey(_appAddr(1), true, 1, _bytes(_appPkPath(1)), false);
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
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            abi.encodeWithSelector(Coldread.KeyNotUsable.selector, _appAddr(1), uint8(4))
        );
    }

    function testApplyWrongAlgo() public {
        _createJob(1);
        MockPqcKeys(KEYS).setKey(_appAddr(1), true, 2, _bytes(_appPkPath(1)), true);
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
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            abi.encodeWithSelector(Coldread.KeyNotUsable.selector, _appAddr(1), uint8(3))
        );
    }

    function testApplyOutsiderSignature() public {
        _createJob(1);
        string memory base = _applyPath(1, 1, "");
        _allow(
            _bytes("actors/outsider.pk"),
            _bytes("forgeries.applyOutsider.sig"),
            PqcLib.pqMessage(_b32(string.concat(base, "applyDigest")))
        );
        // The outsider's key is registered for the outsider, not the applicant,
        // so verification with the applicant's key fails.
        _expectRevert(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(1),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes("forgeries.applyOutsider.sig")
                )
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _appAddr(1))
        );
    }

    function testApplyTamperedIdentityCt() public {
        // A10: identityCt changed after signing -> BadSignature.
        _createJob(1);
        string memory base = _applyPath(1, 1, "");
        bytes memory ct = _bytes(string.concat(base, "identityCt"));
        ct[0] = bytes1(uint8(ct[0]) ^ 0xff);
        _allowFixture(_appPkPath(1), string.concat(base, "applySig"), _b32(string.concat(base, "applyDigest")));
        _expectRevert(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(1),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    ct,
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _appAddr(1))
        );
    }

    function testApplySigExpired() public {
        _createJob(1);
        string memory base = _applyPath(1, 1, "");
        vm.warp(APPLY_END + 1); // past sigDeadline too, but NotOpen comes first
        _expectRevertSel(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(1),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            Coldread.NotOpen.selector
        );
    }

    function testApplyUnknownJob() public {
        string memory base = _applyPath(1, 1, "");
        _expectRevertSel(
            abi.encodeCall(
                cold.submitApplication,
                (
                    99,
                    _appAddr(1),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    APPLY_END,
                    _bytes(string.concat(base, "applySig"))
                )
            ),
            Coldread.UnknownJob.selector
        );
    }

    function testWithdrawSuccess() public {
        _createJob(1);
        bytes32 appId = _apply(1, 1);
        string memory base = _applyPath(1, 1, "");
        _allowFixture(_appPkPath(1), string.concat(base, "withdrawSig"), _b32(string.concat(base, "withdrawDigest")));
        cold.withdraw(appId, REVIEW_END, _bytes(string.concat(base, "withdrawSig")));
        assertEq(uint256(cold.getApp(appId).status), uint256(Coldread.AppStatus.Withdrawn));
        assertEq(cold.getJob(1).activeCount, 0);
        assertEq(cold.getJob(1).applicationCount, 1);
    }

    function testWithdrawTwice() public {
        _createJob(1);
        bytes32 appId = _apply(1, 1);
        string memory base = _applyPath(1, 1, "");
        _allowFixture(_appPkPath(1), string.concat(base, "withdrawSig"), _b32(string.concat(base, "withdrawDigest")));
        cold.withdraw(appId, REVIEW_END, _bytes(string.concat(base, "withdrawSig")));
        _expectRevertSel(
            abi.encodeCall(cold.withdraw, (appId, REVIEW_END, _bytes(string.concat(base, "withdrawSig")))),
            Coldread.NotApplied.selector
        );
    }

    function testWithdrawAfterCommit() public {
        _job1Committed();
        bytes32 appId = _appId(1, 1); // rejected application
        string memory base = _applyPath(1, 1, "");
        _allowFixture(_appPkPath(1), string.concat(base, "withdrawSig"), _b32(string.concat(base, "withdrawDigest")));
        _expectRevertSel(
            abi.encodeCall(cold.withdraw, (appId, REVIEW_END, _bytes(string.concat(base, "withdrawSig")))),
            Coldread.AlreadyCommitted.selector
        );
    }

    /// C1: once k panel members revealed, the shortlist digest can be signed, so
    /// withdrawals are closed (they would change activeCount under the signatures).
    function testWithdrawLockedOnceKScoresRevealed() public {
        _createJob(1);
        _applyMany(1, 6);
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _revealScore(1, 0);
        _revealScore(1, 1);
        // k - 1 reveals: withdraw still allowed.
        _withdraw(1, 6);
        assertEq(cold.getJob(1).activeCount, 5);
        _revealScore(1, 2);
        bytes32 appId = _appId(1, 5);
        string memory base = _applyPath(1, 5, "");
        _allowFixture(_appPkPath(5), string.concat(base, "withdrawSig"), _b32(string.concat(base, "withdrawDigest")));
        _expectRevertSel(
            abi.encodeCall(cold.withdraw, (appId, REVIEW_END, _bytes(string.concat(base, "withdrawSig")))),
            Coldread.WithdrawLocked.selector
        );
        assertEq(cold.getJob(1).activeCount, 5);
    }

    function testWithdrawUnknownApp() public {
        _expectRevertSel(
            abi.encodeCall(cold.withdraw, (bytes32(uint256(12345)), REVIEW_END, new bytes(4627))),
            Coldread.UnknownApp.selector
        );
    }
}
