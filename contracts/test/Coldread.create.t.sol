// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

contract CreateTest is Base {
    function testCreateJob1() public {
        uint64 id = _createJob(1);
        assertEq(id, 1);
        Coldread.Job memory job = cold.getJob(1);
        assertEq(job.employer, _addr("actors/employer.address"));
        assertEq(job.n, 3);
        assertEq(job.k, 2);
        assertEq(job.maxShortlist, 3);
        assertEq(job.minApplicants, 6);
        assertEq(job.maxApplications, 200);
        assertEq(job.applyDeadline, APPLY_END);
        assertEq(job.reviewDeadline, REVIEW_END);
        assertFalse(job.committed);
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Open));
        (address[] memory panel, bytes32[] memory pkHash, bytes32[] memory kemHash) = cold.panelOf(1);
        assertEq(panel.length, 3);
        assertEq(pkHash[0], keccak256(_bytes("actors/panel0.pk")));
        assertEq(kemHash[0], _b32("actors/panel0.kemHash"));
        assertEq(job.employerPkHash, keccak256(_bytes("actors/employer.pk")));
        assertEq(cold.employerNonce(_addr("actors/employer.address")), 1);
    }

    function testCreateJob2FiveMembers() public {
        _createJob(1); // consumes employer nonce 0; job 2's fixture uses nonce 1
        uint64 id = _createJob(2);
        assertEq(id, 2);
        Coldread.Job memory job = cold.getJob(2);
        assertEq(job.n, 5);
        assertEq(job.k, 3);
        assertEq(job.maxShortlist, 5);
    }

    function testCreateJobIdsIncrement() public {
        _createJob(1);
        _createJob(2);
        // nextJobId is the last assigned id (pre-increment from 0, so the
        // etched test instance and a real deployment agree).
        assertEq(cold.nextJobId(), 2);
    }

    function testCreateSigExpired() public {
        vm.warp(T0 + 601);
        Coldread.JobParams memory p = _jobParams(1);
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))), Coldread.SigExpired.selector
        );
    }

    function testCreateNonceUsed() public {
        _createJob(1);
        // Re-submit job 1's params: nonce 0 was already consumed.
        Coldread.JobParams memory p = _jobParams(1);
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))), Coldread.NonceUsed.selector
        );
    }

    function testCreateMetaTooLarge() public {
        Coldread.JobParams memory p = _jobParams(1);
        bytes memory big = new bytes(8 * 1024 + 1);
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, big, _bytes("jobs/job1.createSig"))), Coldread.MetaTooLarge.selector
        );
    }

    function testCreateMetaHashMismatch() public {
        Coldread.JobParams memory p = _jobParams(1);
        bytes memory other = bytes('{"v":1,"label":"LAB","title":"other"}');
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, other, _bytes("jobs/job1.createSig"))),
            Coldread.MetaHashMismatch.selector
        );
    }

    function testCreatePanelTooSmall() public {
        Coldread.JobParams memory p = _jobParams(1);
        address[] memory panel = new address[](2);
        panel[0] = _panelAddr(0);
        panel[1] = _panelAddr(1);
        p.panel = panel;
        bytes32[] memory kem = new bytes32[](2);
        kem[0] = _b32("actors/panel0.kemHash");
        kem[1] = _b32("actors/panel1.kemHash");
        p.panelKemHash = kem;
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))), Coldread.PanelSize.selector
        );
    }

    function testCreateBadThreshold() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.threshold = 1; // k must be >= 2
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))), Coldread.BadThreshold.selector
        );
    }

    function testCreateBadThresholdMajority() public {
        Coldread.JobParams memory p = _jobParams(2); // n=5
        p.threshold = 2; // 2k=4 <= 5
        p.nonce = 0; // job 2's fixture nonce is 1; use 0 to reach the threshold check
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(2), _bytes("jobs/job2.createSig"))), Coldread.BadThreshold.selector
        );
    }

    /// @dev Job-1 params rebuilt with a 4-member panel (for the exact-half
    ///      threshold boundary). No loop / no string formatting: the via-IR
    ///      Yul stack limit bites when those are combined with the struct
    ///      in one function. The 4th KEM hash is an arbitrary distinct
    ///      constant — _checkJobParams only checks the array length here.
    function _jobParams4Panel() internal view returns (Coldread.JobParams memory p) {
        p = _jobParams(1); // n=3
        address[] memory panel = new address[](4);
        panel[0] = _panelAddr(0);
        panel[1] = _panelAddr(1);
        panel[2] = _panelAddr(2);
        panel[3] = _panelAddr(3);
        bytes32[] memory kem = _b32Array("jobs/job1.panelKemHash");
        bytes32[] memory kem4 = new bytes32[](4);
        kem4[0] = kem[0];
        kem4[1] = kem[1];
        kem4[2] = kem[2];
        kem4[3] = bytes32(uint256(0xC01D4));
        p.panel = panel;
        p.panelKemHash = kem4;
    }

    /// @dev Fabricate a signature over a create digest and register it in
    ///      the mock verifier, so a createJob with custom params can pass
    ///      signature verification without a fixture. Split out so the
    ///      calling test stays shallow for the via-IR Yul stack limit.
    function _fabricatedCreateSig(Coldread.JobParams memory p) internal returns (bytes memory sig) {
        bytes32 paramsHash = cold.paramsHashOf(p);
        bytes32 digest = cold.digestCreate(p.employer, p.nonce, p.sigDeadline, paramsHash);
        sig = new bytes(4627);
        _allow(_bytes("actors/employer.pk"), sig, PqcLib.pqMessage(digest));
    }

    function testCreateBadThresholdExactHalf() public {
        Coldread.JobParams memory p = _jobParams4Panel();
        // Exact half k=2 is NOT a strict majority (2k == n) and must revert.
        p.threshold = 2; // 2*2 == 4 == n
        p.nonce = 0;
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))), Coldread.BadThreshold.selector
        );
    }

    function testCreateBadShortlistCap() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.maxShortlist = 11;
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))),
            Coldread.BadShortlistCap.selector
        );
    }

    function testCreateMaxShortlistCeilingAccepted() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.maxShortlist = 10; // the ceiling: valid, must be accepted
        p.minApplicants = 11; // must be >= maxShortlist + 1
        p.nonce = 0;
        bytes memory sig = _fabricatedCreateSig(p);
        uint64 id = cold.createJob(p, _meta(1), sig);
        assertEq(id, 1);
        assertEq(uint256(cold.stateOf(1)), uint256(Coldread.JobState.Open));
    }

    function testCreateBadMinApplicants() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.minApplicants = 3; // must be >= maxShortlist+1 = 4
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))),
            Coldread.BadMinApplicants.selector
        );
    }

    function testCreateBadMaxApplications() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.maxApplications = 251;
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))),
            Coldread.BadMaxApplications.selector
        );
    }

    function testCreateBadDeadlines() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.applyDeadline = T0 + 59; // less than MIN_PERIOD ahead
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))), Coldread.BadDeadlines.selector
        );
    }

    function testCreatePanelDuplicate() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.panel[1] = p.panel[0];
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))),
            Coldread.PanelDuplicate.selector
        );
    }

    function testCreateEmployerInPanel() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.panel[1] = p.employer;
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))),
            Coldread.EmployerInPanel.selector
        );
    }

    function testCreatePanelKeyReuse() public {
        // Panel member 2 registered with member 1's key: same pk hash.
        MockPqcKeys(KEYS).setKey(_panelAddr(1), true, 1, _bytes("actors/panel0.pk"), true);
        Coldread.JobParams memory p = _jobParams(1);
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))),
            Coldread.PanelKeyReuse.selector
        );
    }

    function testCreateKemHashInvalidZero() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.panelKemHash[1] = bytes32(0);
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))),
            Coldread.KemHashInvalid.selector
        );
    }

    function testCreateKemHashDuplicate() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.panelKemHash[1] = p.panelKemHash[0];
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))),
            Coldread.KemHashInvalid.selector
        );
    }

    function testCreateKemHashEqualsEmployer() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.panelKemHash[1] = p.employerKemHash;
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))),
            Coldread.KemHashInvalid.selector
        );
    }

    function testCreateUnregisteredEmployerKey() public {
        MockPqcKeys(KEYS).clearKey(_addr("actors/employer.address"));
        Coldread.JobParams memory p = _jobParams(1);
        _expectRevert(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))),
            abi.encodeWithSelector(Coldread.KeyNotUsable.selector, _addr("actors/employer.address"), uint8(2))
        );
    }

    function testCreateLegacyPoPFalseEmployer() public {
        MockPqcKeys(KEYS).setKey(_addr("actors/employer.address"), true, 1, _bytes("actors/employer.pk"), false);
        Coldread.JobParams memory p = _jobParams(1);
        _expectRevert(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))),
            abi.encodeWithSelector(Coldread.KeyNotUsable.selector, _addr("actors/employer.address"), uint8(4))
        );
    }

    function testCreateBadSignatureWrongJobSig() public {
        // Job 2's create signature used on job 1's params.
        Coldread.JobParams memory p = _jobParams(1);
        _allowFixture("actors/employer.pk", "jobs/job2.createSig", _b32("jobs/job2.createDigest"));
        _expectRevert(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job2.createSig"))),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _addr("actors/employer.address"))
        );
    }

    function testCreateEvent() public {
        // NOTE: vm.expectEmit does not work here — the harness's fixture
        // reads (cheatcode calls) between the expectation and the contract
        // call make Foundry fail the test with "log != expected log" before
        // the contract is even called. recordLogs + manual decode asserts
        // the full event instead (topics AND data).
        vm.recordLogs();
        _createJob(1);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 1, "expected exactly one log");
        Vm.Log memory log = logs[0];
        assertEq(log.emitter, COLDREAD_ADDR);
        assertEq(log.topics.length, 3, "sig + jobId + employer");
        assertEq(
            log.topics[0],
            keccak256(
                "JobCreated(uint64,address,address[],uint8,uint8,uint16,uint16,uint64,uint64,uint64,uint64,bytes32,bytes32[],bytes32,bytes32[],bytes32,address,uint64,bytes)"
            )
        );
        assertEq(uint256(log.topics[1]), 1);
        assertEq(address(uint160(uint256(log.topics[2]))), _addr("actors/employer.address"));
        (
            address[] memory panel,
            uint8 threshold,
            uint8 maxShortlist,
            uint16 minApplicants,
            uint16 maxApplications,
            uint64 applyDeadline,
            uint64 scoreCommitWindow,
            uint64 reviewDeadline,
            uint64 revealWindow,
            bytes32 metaHash,
            bytes32[] memory panelKemHash,
            bytes32 employerKemHash,
            bytes32[] memory panelPkHash,
            bytes32 employerPkHash,
            address panelMultisig,
            uint64 atBlock,
            bytes memory meta
        ) = abi.decode(
            log.data,
            (
                address[],
                uint8,
                uint8,
                uint16,
                uint16,
                uint64,
                uint64,
                uint64,
                uint64,
                bytes32,
                bytes32[],
                bytes32,
                bytes32[],
                bytes32,
                address,
                uint64,
                bytes
            )
        );
        assertEq(panel, _jobParams(1).panel);
        assertEq(threshold, 2);
        assertEq(maxShortlist, 3);
        assertEq(minApplicants, 6);
        assertEq(maxApplications, 200);
        assertEq(applyDeadline, APPLY_END);
        assertEq(scoreCommitWindow, 3600);
        assertEq(reviewDeadline, REVIEW_END);
        assertEq(revealWindow, 3600);
        assertEq(metaHash, _b32("jobs/job1.metaHash"));
        assertEq(panelKemHash, _jobParams(1).panelKemHash);
        assertEq(employerKemHash, _b32("actors/employer.kemHash"));
        bytes32[] memory wantPkHash = new bytes32[](3);
        for (uint256 i; i < 3; i++) {
            wantPkHash[i] = keccak256(_bytes(_panelPkPath(i)));
        }
        assertEq(panelPkHash, wantPkHash);
        assertEq(employerPkHash, keccak256(_bytes("actors/employer.pk")));
        assertEq(panelMultisig, address(0));
        assertEq(atBlock, uint64(block.number));
        assertEq(meta, _meta(1));
    }
}
