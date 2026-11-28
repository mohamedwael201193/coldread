// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

contract CreateTest is Base {
    function testCreateJob1() public {
        uint64 id = _createJob(1);
        assertEq(id, 1);
        Coldread.Job memory job = cold.getJob(1);
        assertEq(job.employer, _addr("actors.employer.address"));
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
        assertEq(pkHash[0], keccak256(_bytes("actors.panel[0].pk")));
        assertEq(kemHash[0], _b32("actors.panel[0].kemHash"));
        assertEq(job.employerPkHash, keccak256(_bytes("actors.employer.pk")));
        assertEq(cold.employerNonce(_addr("actors.employer.address")), 1);
    }

    function testCreateJob2FiveMembers() public {
        uint64 id = _createJob(2);
        assertEq(id, 1);
        Coldread.Job memory job = cold.getJob(1);
        assertEq(job.n, 5);
        assertEq(job.k, 3);
        assertEq(job.maxShortlist, 5);
    }

    function testCreateJobIdsIncrement() public {
        _createJob(1);
        _createJob(2);
        assertEq(cold.nextJobId(), 3);
    }

    function testCreateSigExpired() public {
        vm.warp(T0 + 601);
        Coldread.JobParams memory p = _jobParams(1);
        vm.expectRevert(Coldread.SigExpired.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateNonceUsed() public {
        _createJob(1);
        // Same nonce 0 again: the employer nonce is now 1.
        Coldread.JobParams memory p = _jobParams(2);
        vm.expectRevert(Coldread.NonceUsed.selector);
        cold.createJob(p, _meta(2), _bytes('jobs."2".createSig'));
    }

    function testCreateMetaTooLarge() public {
        Coldread.JobParams memory p = _jobParams(1);
        bytes memory big = new bytes(8 * 1024 + 1);
        vm.expectRevert(Coldread.MetaTooLarge.selector);
        cold.createJob(p, big, _bytes('jobs."1".createSig'));
    }

    function testCreateMetaHashMismatch() public {
        Coldread.JobParams memory p = _jobParams(1);
        bytes memory other = bytes('{"v":1,"label":"LAB","title":"other"}');
        vm.expectRevert(Coldread.MetaHashMismatch.selector);
        cold.createJob(p, other, _bytes('jobs."1".createSig'));
    }

    function testCreatePanelTooSmall() public {
        Coldread.JobParams memory p = _jobParams(1);
        address[] memory panel = new address[](2);
        panel[0] = _panelAddr(0);
        panel[1] = _panelAddr(1);
        p.panel = panel;
        bytes32[] memory kem = new bytes32[](2);
        kem[0] = _b32("actors.panel[0].kemHash");
        kem[1] = _b32("actors.panel[1].kemHash");
        p.panelKemHash = kem;
        vm.expectRevert(Coldread.PanelSize.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateBadThreshold() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.threshold = 1; // k must be >= 2
        vm.expectRevert(Coldread.BadThreshold.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateBadThresholdMajority() public {
        Coldread.JobParams memory p = _jobParams(2); // n=5
        p.threshold = 2; // 2k=4 <= 5
        vm.expectRevert(Coldread.BadThreshold.selector);
        cold.createJob(p, _meta(2), _bytes('jobs."2".createSig'));
    }

    function testCreateBadShortlistCap() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.maxShortlist = 11;
        vm.expectRevert(Coldread.BadShortlistCap.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateBadMinApplicants() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.minApplicants = 3; // must be >= maxShortlist+1 = 4
        vm.expectRevert(Coldread.BadMinApplicants.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateBadMaxApplications() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.maxApplications = 251;
        vm.expectRevert(Coldread.BadMaxApplications.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateBadDeadlines() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.applyDeadline = T0 + 59; // less than MIN_PERIOD ahead
        vm.expectRevert(Coldread.BadDeadlines.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreatePanelDuplicate() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.panel[1] = p.panel[0];
        vm.expectRevert(Coldread.PanelDuplicate.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateEmployerInPanel() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.panel[1] = p.employer;
        vm.expectRevert(Coldread.EmployerInPanel.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreatePanelKeyReuse() public {
        // Panel member 2 registered with member 1's key: same pk hash.
        MockPqcKeys(KEYS).setKey(_panelAddr(1), true, 1, _bytes("actors.panel[0].pk"), true);
        Coldread.JobParams memory p = _jobParams(1);
        vm.expectRevert(Coldread.PanelKeyReuse.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateKemHashInvalidZero() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.panelKemHash[1] = bytes32(0);
        vm.expectRevert(Coldread.KemHashInvalid.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateKemHashDuplicate() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.panelKemHash[1] = p.panelKemHash[0];
        vm.expectRevert(Coldread.KemHashInvalid.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateKemHashEqualsEmployer() public {
        Coldread.JobParams memory p = _jobParams(1);
        p.panelKemHash[1] = p.employerKemHash;
        vm.expectRevert(Coldread.KemHashInvalid.selector);
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateUnregisteredEmployerKey() public {
        MockPqcKeys(KEYS).clearKey(_addr("actors.employer.address"));
        Coldread.JobParams memory p = _jobParams(1);
        vm.expectRevert(
            abi.encodeWithSelector(Coldread.KeyNotUsable.selector, _addr("actors.employer.address"), uint8(2))
        );
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateLegacyPoPFalseEmployer() public {
        MockPqcKeys(KEYS).setKey(_addr("actors.employer.address"), true, 1, _bytes("actors.employer.pk"), false);
        Coldread.JobParams memory p = _jobParams(1);
        vm.expectRevert(
            abi.encodeWithSelector(Coldread.KeyNotUsable.selector, _addr("actors.employer.address"), uint8(4))
        );
        cold.createJob(p, _meta(1), _bytes('jobs."1".createSig'));
    }

    function testCreateBadSignatureWrongJobSig() public {
        // Job 2's create signature used on job 1's params.
        Coldread.JobParams memory p = _jobParams(1);
        _allowFixture("actors.employer.pk", 'jobs."2".createSig', _b32('jobs."2".createDigest'));
        vm.expectRevert(
            abi.encodeWithSelector(Coldread.BadSignature.selector, _addr("actors.employer.address"))
        );
        cold.createJob(p, _meta(1), _bytes('jobs."2".createSig'));
    }

    function testCreateEvent() public {
        vm.expectEmit(true, true, false, false, COLDREAD_ADDR);
        emit Coldread.JobCreated(
            1,
            _addr("actors.employer.address"),
            _jobParams(1).panel,
            2,
            3,
            6,
            200,
            APPLY_END,
            3600,
            REVIEW_END,
            3600,
            _b32('jobs."1".metaHash'),
            _jobParams(1).panelKemHash,
            _b32("actors.employer.kemHash"),
            new bytes32[](0),
            bytes32(0),
            address(0),
            uint64(block.number),
            _meta(1)
        );
        _createJob(1);
    }
}
