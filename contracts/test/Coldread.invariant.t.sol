// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice Invariant handler: drives job 1 through its lifecycle with
///         fuzzed actions, using the real fixture signatures. Every action
///         is a low-level call (reverts are caught as `ok == false`); ghost
///         state is synced at the start of each action and updated on
///         success, so the invariant checks read history the chain alone
///         does not keep (commit signers, reveal gates, commit times).
contract InvariantHandler is Base {
    // ---- ghost state (read by the invariant test) ----
    bool public jobCreated;
    bool public snapshotTaken;
    bool public seenCommitted;
    uint64 public seenCommittedBlock;
    bytes32 public seenShortlistHash;
    uint8[] public commitSigners;
    uint256 public commitSignerCount;
    mapping(uint8 => bool) public commitSignerRevealed;
    mapping(uint8 => uint64) public commitTime;
    mapping(uint8 => bool) public revealedAt;
    mapping(uint8 => bool) public revealGateOk;
    mapping(bytes32 => bool) public wasWithdrawn;
    mapping(bytes32 => bool) public wasReleased;
    mapping(bytes32 => bool) public neverRevealableSeen;

    // Job snapshot (I9): taken at creation, must never change.
    address public snapEmployer;
    uint8 public snapN;
    uint8 public snapK;
    uint8 public snapMaxShortlist;
    uint16 public snapMinApplicants;
    uint16 public snapMaxApplications;
    uint64 public snapApplyDeadline;
    uint64 public snapReviewDeadline;
    uint64 public snapRevealWindow;
    address[] public snapPanel;
    uint256 public snapPanelLength;
    bytes32[] public snapPanelPkHash;
    bytes32[] public snapPanelKemHash;

    constructor() {
        cold = Coldread(COLDREAD_ADDR);
    }

    // ---- sync: observe current state into ghost (runs before each action) ----
    function _sync() internal {
        Coldread.Job memory job = cold.getJob(1);
        if (job.employer == address(0)) return;
        if (!snapshotTaken) {
            snapshotTaken = true;
            snapEmployer = job.employer;
            snapN = job.n;
            snapK = job.k;
            snapMaxShortlist = job.maxShortlist;
            snapMinApplicants = job.minApplicants;
            snapMaxApplications = job.maxApplications;
            snapApplyDeadline = job.applyDeadline;
            snapReviewDeadline = job.reviewDeadline;
            snapRevealWindow = job.revealWindow;
            (address[] memory panel, bytes32[] memory pkHash, bytes32[] memory kemHash) = cold.panelOf(1);
            snapPanel = panel;
            snapPanelLength = panel.length;
            snapPanelPkHash = pkHash;
            snapPanelKemHash = kemHash;
        }
        if (job.revealCount >= job.k && !activeLocked) {
            activeLocked = true;
            activeAtLock = job.activeCount;
        }
        if (job.committed && !seenCommitted) {
            seenCommitted = true;
            seenCommittedBlock = job.committedBlock;
            seenShortlistHash = job.shortlistHash;
        }
        bytes32[] memory ids = cold.jobAppIds(1, 0, 250);
        for (uint256 i; i < ids.length; i++) {
            Coldread.App memory app = cold.getApp(ids[i]);
            if (app.status == Coldread.AppStatus.Withdrawn) wasWithdrawn[ids[i]] = true;
            if (app.status == Coldread.AppStatus.Released) wasReleased[ids[i]] = true;
            (bool revealable,) = cold.neverRevealable(ids[i]);
            if (revealable) neverRevealableSeen[ids[i]] = true;
        }
    }

    function _call(bytes memory data) internal returns (bool ok) {
        (ok,) = address(cold).call(data);
    }

    // ---- actions (all fuzz-targeted) ----

    function createJob() external {
        _sync();
        if (jobCreated) return;
        Coldread.JobParams memory p = _jobParams(1);
        string memory base = "jobs/job1";
        _allowFixture(
            "actors/employer.pk", string.concat(base, ".createSig"), _b32(string.concat(base, ".createDigest"))
        );
        bool ok = _call(abi.encodeCall(cold.createJob, (p, _meta(1), _bytes(string.concat(base, ".createSig")))));
        if (ok) jobCreated = true;
    }

    function applyToJob(uint8 seed) external {
        _sync();
        uint256 appIdx = uint256(seed) % 12 + 1;
        string memory base = _applyPath(1, appIdx, "");
        _allowFixture(_appPkPath(appIdx), string.concat(base, "applySig"), _b32(string.concat(base, "applyDigest")));
        _call(
            abi.encodeCall(
                cold.submitApplication,
                (
                    1,
                    _appAddr(appIdx),
                    _bytes(string.concat(base, "skillsEnvelope")),
                    _bytes(string.concat(base, "identityCt")),
                    _b32(string.concat(base, "kCommit")),
                    uint64(_uint("jobs/job1.applyDeadline")),
                    _bytes(string.concat(base, "applySig"))
                )
            )
        );
    }

    /// I13 ghost state: activeCount observed once revealCount >= k.
    bool public activeLocked;
    uint16 public activeAtLock;

    function withdraw(uint8 seed) external {
        _sync();
        uint256 appIdx = uint256(seed) % 12 + 1;
        string memory base = _applyPath(1, appIdx, "");
        _allowFixture(
            _appPkPath(appIdx), string.concat(base, "withdrawSig"), _b32(string.concat(base, "withdrawDigest"))
        );
        _call(
            abi.encodeCall(cold.withdraw, (_appId(1, appIdx), REVIEW_END, _bytes(string.concat(base, "withdrawSig"))))
        );
    }

    function commitScore(uint8 seed) external {
        _sync();
        uint256 memberIdx = uint256(seed) % 3;
        string memory base = string.concat("scores/j1_m", vm.toString(memberIdx));
        _allowFixture(
            _panelPkPath(memberIdx), string.concat(base, ".commitSig"), _b32(string.concat(base, ".commitDigest"))
        );
        bool ok = _call(
            abi.encodeCall(
                cold.commitScores,
                (
                    1,
                    uint8(memberIdx),
                    _b32(string.concat(base, ".commitHash")),
                    COMMIT_END,
                    _bytes(string.concat(base, ".commitSig"))
                )
            )
        );
        if (ok) commitTime[uint8(memberIdx)] = uint64(block.timestamp);
    }

    function revealScore(uint8 seed) external {
        _sync();
        uint256 memberIdx = uint256(seed) % 3;
        Coldread.Job memory job = cold.getJob(1);
        bool gateOpen =
            job.commitCount == job.n || block.timestamp > uint256(job.applyDeadline) + uint256(job.scoreCommitWindow);
        string memory base = string.concat("scores/j1_m", vm.toString(memberIdx));
        bool ok = _call(
            abi.encodeCall(
                cold.revealScores,
                (1, uint8(memberIdx), _bytes(string.concat(base, ".doc")), _b32(string.concat(base, ".salt")))
            )
        );
        if (ok) {
            revealedAt[uint8(memberIdx)] = true;
            revealGateOk[uint8(memberIdx)] = gateOpen;
        }
    }

    function commitShortlist(uint8 seed) external {
        _sync();
        string memory key = seed % 3 == 0 ? "j1_full" : seed % 3 == 1 ? "j1_full_02" : "j1_full_12";
        (uint64 jobId, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts(key);
        (, bytes32[] memory docs) = cold.scoreStatus(1);
        bool[] memory revealed = new bool[](signerIdx.length);
        for (uint256 i; i < signerIdx.length; i++) {
            revealed[i] = docs[signerIdx[i]] != bytes32(0);
        }
        bool ok = _call(abi.encodeCall(cold.commitShortlist, (jobId, appIds, signerIdx, sigs, REVIEW_END)));
        if (ok) {
            delete commitSigners;
            commitSignerCount = signerIdx.length;
            for (uint256 i; i < signerIdx.length; i++) {
                commitSigners.push(signerIdx[i]);
                commitSignerRevealed[signerIdx[i]] = revealed[i];
            }
        }
    }

    function release(uint8 seed) external {
        _sync();
        uint256[3] memory shortlisted = [uint256(2), uint256(5), uint256(9)];
        uint256 appIdx = shortlisted[uint256(seed) % 3];
        string memory base = _applyPath(1, appIdx, "");
        _allowFixture(_appPkPath(appIdx), string.concat(base, "releaseSig"), _b32(string.concat(base, "releaseDigest")));
        _call(
            abi.encodeCall(
                cold.release,
                (
                    _appId(1, appIdx),
                    _bytes(string.concat(base, "envelope")),
                    T0 + 20000,
                    _bytes(string.concat(base, "releaseSig"))
                )
            )
        );
    }

    function ack(uint8 seed, bool okFlag) external {
        _sync();
        uint256[3] memory shortlisted = [uint256(2), uint256(5), uint256(9)];
        uint256 appIdx = shortlisted[(uint256(seed) / 4) % 3];
        uint256 signerIdx = uint256(seed) % 4;
        string memory key =
            string.concat("j1_a", vm.toString(appIdx), "_s", vm.toString(signerIdx), "_", okFlag ? "true" : "false");
        string memory base = string.concat("acks/", key);
        string memory pkPath = signerIdx == 3 ? "actors/employer.pk" : _panelPkPath(signerIdx);
        _allowFixture(pkPath, string.concat(base, ".ackSig"), _b32(string.concat(base, ".ackDigest")));
        _call(
            abi.encodeCall(
                cold.ackRelease,
                (_appId(1, appIdx), uint8(signerIdx), okFlag, T0 + 30000, _bytes(string.concat(base, ".ackSig")))
            )
        );
    }

    function warpTime(uint64 delta) external {
        _sync();
        vm.warp(block.timestamp + (uint256(delta) % 3600));
    }

    function rollBlocks(uint64 delta) external {
        _sync();
        vm.roll(block.number + (uint256(delta) % 5) + 1);
    }
}

/// @notice Invariants I1–I12 (plan §5.5), checked after every handler call.
contract InvariantTest is Base {
    InvariantHandler internal handler;

    function setUp() public override {
        super.setUp();
        handler = new InvariantHandler();
        targetContract(address(handler));
        bytes4[] memory selectors = new bytes4[](10);
        selectors[0] = InvariantHandler.createJob.selector;
        selectors[1] = InvariantHandler.applyToJob.selector;
        selectors[2] = InvariantHandler.withdraw.selector;
        selectors[3] = InvariantHandler.commitScore.selector;
        selectors[4] = InvariantHandler.revealScore.selector;
        selectors[5] = InvariantHandler.commitShortlist.selector;
        selectors[6] = InvariantHandler.release.selector;
        selectors[7] = InvariantHandler.ack.selector;
        selectors[8] = InvariantHandler.warpTime.selector;
        selectors[9] = InvariantHandler.rollBlocks.selector;
        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
        // Every run starts with a live job; the fuzzer drives the rest.
        handler.createJob();
    }

    /// @notice Deterministic handler smoke test: the handler must be able to
    ///         drive the full lifecycle (commit -> release -> ack) so the
    ///         random walk's coverage of I1/I7/I8 is not vacuous.
    function testHandlerReachesRelease() public {
        handler.createJob();
        for (uint8 i = 1; i <= 12; i++) {
            handler.applyToJob(i);
        }
        vm.warp(APPLY_END + 1); // handler.warpTime caps at +3600s per call
        handler.commitScore(0);
        handler.commitScore(1);
        handler.commitScore(2);
        handler.revealScore(0);
        handler.revealScore(1);
        handler.revealScore(2);
        handler.commitShortlist(0);
        assertTrue(cold.getJob(1).committed, "handler did not commit");
        assertGe(handler.commitSignerCount(), 2, "handler commit had < k signers");
        handler.rollBlocks(1);
        handler.release(0);
        assertEq(
            uint256(cold.getApp(_appId(1, 2)).status), uint256(Coldread.AppStatus.Released), "handler did not release"
        );
        handler.ack(0, true);
        assertEq(cold.acks(_appId(1, 2), 0), 1, "handler ack not recorded");
        // Invariants hold on the reached state too.
        invariant_I1();
        invariant_I2();
        invariant_I8();
        invariant_I11();
        invariant_I12();
    }

    function _apps() internal view returns (bytes32[] memory ids, Coldread.App[] memory apps) {
        ids = cold.jobAppIds(1, 0, 250);
        apps = new Coldread.App[](ids.length);
        for (uint256 i; i < ids.length; i++) {
            apps[i] = cold.getApp(ids[i]);
        }
    }

    /// I1: Released implies committed, releasedBlock > committedBlock,
    /// releasedAt <= revealDeadline.
    function invariant_I1() public view {
        Coldread.Job memory job = cold.getJob(1);
        (bytes32[] memory ids, Coldread.App[] memory apps) = _apps();
        for (uint256 i; i < ids.length; i++) {
            if (apps[i].status == Coldread.AppStatus.Released) {
                assertTrue(job.committed, "I1: released without commit");
                assertGt(apps[i].releasedBlock, job.committedBlock, "I1: releasedBlock <= committedBlock");
                assertLe(apps[i].releasedAt, job.revealDeadline, "I1: released after revealDeadline");
            }
        }
    }

    /// I2: shortlistCount <= maxShortlist <= 10; Shortlisted+Released count
    /// equals shortlistCount.
    function invariant_I2() public view {
        Coldread.Job memory job = cold.getJob(1);
        assertLe(job.shortlistCount, job.maxShortlist, "I2: shortlistCount > maxShortlist");
        assertLe(job.maxShortlist, 10, "I2: maxShortlist > 10");
        (bytes32[] memory ids, Coldread.App[] memory apps) = _apps();
        uint256 count;
        for (uint256 i; i < ids.length; i++) {
            if (apps[i].status == Coldread.AppStatus.Shortlisted || apps[i].status == Coldread.AppStatus.Released) {
                count++;
            }
        }
        assertEq(count, job.shortlistCount, "I2: listed count != shortlistCount");
    }

    /// I3: committed is monotone; committedBlock and shortlistHash never
    /// change after the first commit.
    function invariant_I3() public view {
        Coldread.Job memory job = cold.getJob(1);
        if (handler.seenCommitted()) {
            assertTrue(job.committed, "I3: committed went false");
            assertEq(job.committedBlock, handler.seenCommittedBlock(), "I3: committedBlock changed");
            assertEq(job.shortlistHash, handler.seenShortlistHash(), "I3: shortlistHash changed");
        }
    }

    /// I4: status DAG — a Withdrawn app never becomes Shortlisted/Released;
    /// a Released app stays Released.
    function invariant_I4() public view {
        (bytes32[] memory ids, Coldread.App[] memory apps) = _apps();
        for (uint256 i; i < ids.length; i++) {
            if (handler.wasWithdrawn(ids[i])) {
                assertEq(
                    uint256(apps[i].status), uint256(Coldread.AppStatus.Withdrawn), "I4: withdrawn app left Withdrawn"
                );
            }
            if (handler.wasReleased(ids[i])) {
                assertEq(
                    uint256(apps[i].status), uint256(Coldread.AppStatus.Released), "I4: released app left Released"
                );
            }
        }
    }

    /// I5: appliedAt <= applyDeadline < committedAt.
    function invariant_I5() public view {
        Coldread.Job memory job = cold.getJob(1);
        (bytes32[] memory ids, Coldread.App[] memory apps) = _apps();
        for (uint256 i; i < ids.length; i++) {
            assertLe(apps[i].appliedAt, job.applyDeadline, "I5: applied after applyDeadline");
            if (job.committed) {
                assertLt(job.applyDeadline, job.committedAt, "I5: applyDeadline >= committedAt");
            }
        }
    }

    /// I6: applicationCount <= maxApplications; activeCount =
    /// applicationCount - withdrawn; activeCount >= minApplicants at commit.
    function invariant_I6() public view {
        Coldread.Job memory job = cold.getJob(1);
        assertLe(job.applicationCount, job.maxApplications, "I6: applicationCount > maxApplications");
        (bytes32[] memory ids, Coldread.App[] memory apps) = _apps();
        uint256 withdrawn;
        for (uint256 i; i < ids.length; i++) {
            if (apps[i].status == Coldread.AppStatus.Withdrawn) withdrawn++;
        }
        assertEq(job.activeCount, job.applicationCount - withdrawn, "I6: activeCount mismatch");
        if (job.committed) {
            assertGe(job.activeCount, job.minApplicants, "I6: committed below minApplicants");
        }
    }

    /// I13: once revealCount >= k (shortlist digest signable), activeCount never changes.
    function invariant_I13() public view {
        if (handler.activeLocked()) {
            assertEq(cold.getJob(1).activeCount, handler.activeAtLock(), "I13: activeCount changed after k reveals");
        }
    }

    /// I7: rejection permanence — once neverRevealable, always
    /// neverRevealable and never Released.
    function invariant_I7() public view {
        (bytes32[] memory ids, Coldread.App[] memory apps) = _apps();
        for (uint256 i; i < ids.length; i++) {
            if (handler.neverRevealableSeen(ids[i])) {
                (bool revealable,) = cold.neverRevealable(ids[i]);
                assertTrue(revealable, "I7: neverRevealable went false");
                assertTrue(apps[i].status != Coldread.AppStatus.Released, "I7: rejected app released");
            }
        }
    }

    /// I8: a commit exists only with at least k distinct panel signatures
    /// over the exact digest, each from a member who had revealed scores.
    function invariant_I8() public view {
        Coldread.Job memory job = cold.getJob(1);
        if (job.committed) {
            uint256 nSigners = handler.commitSignerCount();
            assertGe(nSigners, job.k, "I8: fewer than k commit signers");
            for (uint256 i; i < nSigners; i++) {
                uint8 signer = handler.commitSigners(i);
                assertTrue(handler.commitSignerRevealed(signer), "I8: signer had not revealed");
            }
        }
    }

    /// I9: panel, employer, key pins, caps, deadlines never change after
    /// createJob; panel pk hashes and KEM hashes are pairwise distinct.
    function invariant_I9() public view {
        if (!handler.snapshotTaken()) return;
        Coldread.Job memory job = cold.getJob(1);
        assertEq(job.employer, handler.snapEmployer(), "I9: employer changed");
        assertEq(job.n, handler.snapN(), "I9: n changed");
        assertEq(job.k, handler.snapK(), "I9: k changed");
        assertEq(job.maxShortlist, handler.snapMaxShortlist(), "I9: maxShortlist changed");
        assertEq(job.minApplicants, handler.snapMinApplicants(), "I9: minApplicants changed");
        assertEq(job.maxApplications, handler.snapMaxApplications(), "I9: maxApplications changed");
        assertEq(job.applyDeadline, handler.snapApplyDeadline(), "I9: applyDeadline changed");
        assertEq(job.reviewDeadline, handler.snapReviewDeadline(), "I9: reviewDeadline changed");
        assertEq(job.revealWindow, handler.snapRevealWindow(), "I9: revealWindow changed");
        (address[] memory panel, bytes32[] memory pkHash, bytes32[] memory kemHash) = cold.panelOf(1);
        assertEq(panel.length, handler.snapPanelLength(), "I9: panel length changed");
        for (uint256 i; i < panel.length; i++) {
            assertEq(panel[i], handler.snapPanel(i), "I9: panel member changed");
            assertEq(pkHash[i], handler.snapPanelPkHash(i), "I9: panel pk hash changed");
            assertEq(kemHash[i], handler.snapPanelKemHash(i), "I9: panel kem hash changed");
            for (uint256 j; j < i; j++) {
                assertTrue(pkHash[i] != pkHash[j], "I9: duplicate panel pk hash");
                assertTrue(kemHash[i] != kemHash[j], "I9: duplicate panel kem hash");
            }
        }
    }

    /// I10: the contract's ETH balance is always 0.
    function invariant_I10() public view {
        assertEq(address(cold).balance, 0, "I10: contract holds ETH");
    }

    /// I11: revealCount <= commitCount <= n; no commit after the window;
    /// a reveal only ever succeeded with the gate open.
    function invariant_I11() public view {
        Coldread.Job memory job = cold.getJob(1);
        assertLe(job.revealCount, job.commitCount, "I11: revealCount > commitCount");
        assertLe(job.commitCount, job.n, "I11: commitCount > n");
        for (uint8 i; i < 3; i++) {
            uint64 t = handler.commitTime(i);
            if (t != 0) assertLe(t, COMMIT_END, "I11: commit after window");
            if (handler.revealedAt(i)) assertTrue(handler.revealGateOk(i), "I11: reveal with gate closed");
        }
    }

    /// I12: scoresHash[i] != 0 implies scoreCommitHash[i] != 0.
    function invariant_I12() public view {
        (bytes32[] memory commits, bytes32[] memory docs) = cold.scoreStatus(1);
        for (uint256 i; i < docs.length; i++) {
            if (docs[i] != bytes32(0)) assertTrue(commits[i] != bytes32(0), "I12: revealed without commit");
        }
    }
}
