// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "forge-std/Test.sol";
import "../src/Coldread.sol";
import "./mocks/MockPqc.sol";

/// @notice Shared harness for the Coldread suites. The mock precompiles are
///         etched at 0x0a01/0x0a02 and Coldread at a fixed address; the chain
///         id is forced to 9800 and time to T0 so the Node-generated fixtures
///         (real ML-DSA-87 signatures over the contract's own digests) match.
///         The mock verifier accepts ONLY triples registered via allow().
contract Base is Test {
    address internal constant VERIFY = 0x0000000000000000000000000000000000000a01;
    address internal constant KEYS = 0x0000000000000000000000000000000000000a02;
    address internal constant COLDREAD_ADDR = 0x000000000000000000000000000000000000C01D;
    uint64 internal constant T0 = 1800000000;
    uint64 internal constant APPLY_END = T0 + 3600;
    uint64 internal constant COMMIT_END = T0 + 7200;
    uint64 internal constant REVIEW_END = T0 + 10800;

    Coldread internal cold;

    /// @dev Etch the pqcVerify stand-in at 0x0a01. Virtual so the
    ///      real-crypto suite can etch the real FFI verifier instead.
    function _etchVerifier() internal virtual {
        MockPqcVerify verifier = new MockPqcVerify();
        vm.etch(VERIFY, address(verifier).code);
    }

    function setUp() public virtual {
        vm.chainId(9800);
        vm.warp(T0);

        _etchVerifier();
        MockPqcKeys keys = new MockPqcKeys();
        vm.etch(KEYS, address(keys).code);

        Coldread impl = new Coldread();
        vm.etch(COLDREAD_ADDR, address(impl).code);
        cold = Coldread(COLDREAD_ADDR);

        // Register every actor's real ML-DSA-87 key in the mock registry.
        _setKey(_addr("actors/employer.address"), _bytes("actors/employer.pk"));
        for (uint256 i; i < 5; i++) {
            _setKey(_panelAddr(i), _bytes(_panelPkPath(i)));
        }
        for (uint256 i; i < 12; i++) {
            _setKey(_appAddr(i + 1), _bytes(_appPkPath(i + 1)));
        }
        _setKey(_addr("actors/outsider.address"), _bytes("actors/outsider.pk"));
    }

    // ---- fixture JSON access ----
    // Path convention: "<dir>/<item>.<json-path>" — the part before the
    // FIRST "." is the file (test/fixtures/<file>.json), the rest is the
    // JSON path inside it, e.g. "applies/j1_a1.applySig" or
    // "actors/employer.pk". Files are per-item (<= ~60 KB): Foundry's EVM
    // memory never shrinks inside one test, so re-reading a 1.46 MB
    // applies.json per accessor blew the gas limit (MemoryOOG at ~1.07G).

    function _slice(bytes memory b, uint256 start, uint256 len) internal pure returns (bytes memory out) {
        out = new bytes(len);
        for (uint256 i; i < len; i++) {
            out[i] = b[start + i];
        }
    }

    /// @dev Split a fixture path into (file content, json path).
    function _json(string memory path) internal view returns (string memory content, string memory jsonPath) {
        bytes memory b = bytes(path);
        uint256 dot = 0;
        while (dot < b.length && b[dot] != bytes1(".")) dot++;
        require(dot < b.length, "bad fixture path");
        string memory file = string.concat("test/fixtures/", string(_slice(b, 0, dot)), ".json");
        content = vm.readFile(file);
        jsonPath = string(_slice(b, dot, b.length - dot)); // keeps the leading "."
    }

    function _addr(string memory path) internal view returns (address) {
        (string memory content, string memory jsonPath) = _json(path);
        return vm.parseJsonAddress(content, jsonPath);
    }

    function _bytes(string memory path) internal view returns (bytes memory) {
        (string memory content, string memory jsonPath) = _json(path);
        return vm.parseJsonBytes(content, jsonPath);
    }

    function _b32(string memory path) internal view returns (bytes32) {
        (string memory content, string memory jsonPath) = _json(path);
        return vm.parseJsonBytes32(content, jsonPath);
    }

    function _uint(string memory path) internal view returns (uint256) {
        (string memory content, string memory jsonPath) = _json(path);
        return vm.parseJsonUint(content, jsonPath);
    }

    function _addrArray(string memory path) internal view returns (address[] memory) {
        (string memory content, string memory jsonPath) = _json(path);
        return vm.parseJsonAddressArray(content, jsonPath);
    }

    function _b32Array(string memory path) internal view returns (bytes32[] memory) {
        (string memory content, string memory jsonPath) = _json(path);
        return vm.parseJsonBytes32Array(content, jsonPath);
    }

    function _uintArray(string memory path) internal view returns (uint256[] memory) {
        (string memory content, string memory jsonPath) = _json(path);
        return vm.parseJsonUintArray(content, jsonPath);
    }

    function _panelAddr(uint256 i) internal view returns (address) {
        return _addr(string.concat("actors/panel", vm.toString(i), ".address"));
    }

    function _panelPkPath(uint256 i) internal pure returns (string memory) {
        return string.concat("actors/panel", vm.toString(i), ".pk");
    }

    function _appAddr(uint256 i) internal view returns (address) {
        return _addr(string.concat("actors/applicant", vm.toString(i), ".address"));
    }

    function _appPkPath(uint256 i) internal pure returns (string memory) {
        return string.concat("actors/applicant", vm.toString(i), ".pk");
    }

    function _applyPath(uint256 jobId, uint256 appIdx, string memory field) internal pure returns (string memory) {
        return string.concat("applies/j", vm.toString(jobId), "_a", vm.toString(appIdx), ".", field);
    }

    // ---- expectRevert replacement ----
    // vm.expectRevert breaks when a fixture read (a cheatcode call) happens
    // between it and the target call ("call didn't revert at a lower depth
    // than cheatcode call depth"). These helpers take pre-built calldata, so
    // all fixture reads happen while building the arguments, before any
    // expectation is active.
    function _expectRevertSel(bytes memory callData, bytes4 sel) internal {
        (bool ok, bytes memory ret) = address(cold).call(callData);
        assertFalse(ok, "expected revert, call succeeded");
        assertEq(bytes4(ret), sel, "wrong revert selector");
    }

    function _expectRevert(bytes memory callData, bytes memory expected) internal {
        (bool ok, bytes memory ret) = address(cold).call(callData);
        assertFalse(ok, "expected revert, call succeeded");
        assertEq(ret, expected, "wrong revert data");
    }

    // ---- mock helpers ----

    function _setKey(address account, bytes memory pk) internal {
        MockPqcKeys(KEYS).setKey(account, true, 1, pk, true);
    }

    function _allow(bytes memory pk, bytes memory sig, bytes memory message) internal {
        MockPqcVerify(VERIFY).allow(pk, sig, message);
    }

    /// @dev Register the exact triple the contract will verify, from fixture paths.
    function _allowFixture(string memory pkPath, string memory sigPath, bytes32 digest) internal {
        bytes memory pk = _bytes(pkPath);
        bytes memory sig = _bytes(sigPath);
        _allow(pk, sig, PqcLib.pqMessage(digest));
    }

    // ---- protocol helpers ----

    function _jobParams(uint256 jobId) internal view returns (Coldread.JobParams memory p) {
        string memory base = string.concat("jobs/job", vm.toString(jobId));
        address[] memory panelAddrs = _addrArray(string.concat(base, ".panel"));
        bytes32[] memory kem = _b32Array(string.concat(base, ".panelKemHash"));
        uint256 n = panelAddrs.length;
        p.employer = _addr("actors/employer.address");
        p.panel = panelAddrs;
        p.panelKemHash = kem;
        p.employerKemHash = _b32("actors/employer.kemHash");
        p.threshold = uint8(_uint(string.concat(base, ".threshold")));
        p.maxShortlist = uint8(_uint(string.concat(base, ".maxShortlist")));
        p.minApplicants = uint16(_uint(string.concat(base, ".minApplicants")));
        p.maxApplications = uint16(_uint(string.concat(base, ".maxApplications")));
        p.applyDeadline = uint64(_uint(string.concat(base, ".applyDeadline")));
        p.scoreCommitWindow = uint64(_uint(string.concat(base, ".scoreCommitWindow")));
        p.reviewDeadline = uint64(_uint(string.concat(base, ".reviewDeadline")));
        p.revealWindow = uint64(_uint(string.concat(base, ".revealWindow")));
        p.metaHash = _b32(string.concat(base, ".metaHash"));
        p.panelMultisig = address(0);
        p.nonce = _uint(string.concat(base, ".nonce"));
        p.sigDeadline = uint64(_uint(string.concat(base, ".sigDeadline")));
    }

    function _meta(uint256 jobId) internal pure returns (bytes memory) {
        if (jobId == 1) return bytes('{"v":1,"label":"LAB","title":"Coldread lab job 1"}');
        if (jobId == 2) return bytes('{"v":1,"label":"LAB","title":"Coldread lab job 2"}');
        return bytes('{"v":1,"label":"LAB","title":"Coldread lab job 3"}');
    }

    function _createJob(uint256 jobId) internal returns (uint64 id) {
        Coldread.JobParams memory p = _jobParams(jobId);
        string memory base = string.concat("jobs/job", vm.toString(jobId));
        _allowFixture(
            "actors/employer.pk", string.concat(base, ".createSig"), _b32(string.concat(base, ".createDigest"))
        );
        id = cold.createJob(p, _meta(jobId), _bytes(string.concat(base, ".createSig")));
    }

    function _appId(uint256 jobId, uint256 appIdx) internal view returns (bytes32) {
        return keccak256(abi.encode(uint64(jobId), _appAddr(appIdx)));
    }

    function _apply(uint256 jobId, uint256 appIdx) internal returns (bytes32 appId) {
        string memory base = _applyPath(jobId, appIdx, "");
        _allowFixture(_appPkPath(appIdx), string.concat(base, "applySig"), _b32(string.concat(base, "applyDigest")));
        appId = cold.submitApplication(
            uint64(jobId),
            _appAddr(appIdx),
            _bytes(string.concat(base, "skillsEnvelope")),
            _bytes(string.concat(base, "identityCt")),
            _b32(string.concat(base, "kCommit")),
            uint64(_uint(string.concat("jobs/job", vm.toString(jobId), ".applyDeadline"))),
            _bytes(string.concat(base, "applySig"))
        );
    }

    function _applyMany(uint256 jobId, uint256 count) internal {
        for (uint256 i = 1; i <= count; i++) {
            _apply(jobId, i);
        }
    }

    function _commitScore(uint256 jobId, uint256 memberIdx) internal {
        string memory base = string.concat("scores/j", vm.toString(jobId), "_m", vm.toString(memberIdx));
        _allowFixture(
            _panelPkPath(memberIdx), string.concat(base, ".commitSig"), _b32(string.concat(base, ".commitDigest"))
        );
        cold.commitScores(
            uint64(jobId),
            uint8(memberIdx),
            _b32(string.concat(base, ".commitHash")),
            uint64(_uint(string.concat("jobs/job", vm.toString(jobId), ".applyDeadline")))
                + uint64(_uint(string.concat("jobs/job", vm.toString(jobId), ".scoreCommitWindow"))),
            _bytes(string.concat(base, ".commitSig"))
        );
    }

    function _revealScore(uint256 jobId, uint256 memberIdx) internal {
        string memory base = string.concat("scores/j", vm.toString(jobId), "_m", vm.toString(memberIdx));
        cold.revealScores(
            uint64(jobId), uint8(memberIdx), _bytes(string.concat(base, ".doc")), _b32(string.concat(base, ".salt"))
        );
    }

    function _shortlistAppIds(uint256 jobId, uint256[] memory appIdxs) internal view returns (bytes32[] memory ids) {
        ids = new bytes32[](appIdxs.length);
        for (uint256 i; i < appIdxs.length; i++) {
            ids[i] = _appId(jobId, appIdxs[i]);
        }
        // Strictly ascending sort (insertion sort; lists are tiny).
        for (uint256 i = 1; i < ids.length; i++) {
            bytes32 key = ids[i];
            uint256 j = i;
            while (j > 0 && uint256(ids[j - 1]) > uint256(key)) {
                ids[j] = ids[j - 1];
                j--;
            }
            ids[j] = key;
        }
    }

    function _withdraw(uint256 jobId, uint256 appIdx) internal {
        string memory base = _applyPath(jobId, appIdx, "");
        _allowFixture(
            _appPkPath(appIdx), string.concat(base, "withdrawSig"), _b32(string.concat(base, "withdrawDigest"))
        );
        cold.withdraw(_appId(jobId, appIdx), REVIEW_END, _bytes(string.concat(base, "withdrawSig")));
    }

    /// @dev Load a fixture shortlist's call parts (and register the signers'
    ///      triples in the mock) so tests can call commitShortlist directly.
    function _shortlistParts(string memory key)
        internal
        returns (uint64 jobId, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs)
    {
        string memory base = string.concat("shortlists/", key);
        jobId = uint64(_uint(string.concat(base, ".jobId")));
        uint256[] memory appIdxs = _uintArray(string.concat(base, ".appIdxs"));
        uint256[] memory signerIdxs = _uintArray(string.concat(base, ".signerIdxs"));
        appIds = _shortlistAppIds(jobId, appIdxs);
        signerIdx = new uint8[](signerIdxs.length);
        sigs = new bytes[](signerIdxs.length);
        for (uint256 i; i < signerIdxs.length; i++) {
            uint256 s = signerIdxs[i];
            signerIdx[i] = uint8(s);
            string memory sigPath = string.concat(base, ".sigs[", vm.toString(s), "]");
            sigs[i] = _bytes(sigPath);
            _allow(_bytes(_panelPkPath(s)), sigs[i], PqcLib.pqMessage(_b32(string.concat(base, ".shortDigest"))));
        }
    }

    function _commitShortlistFixture(string memory key) internal {
        (uint64 jobId, bytes32[] memory appIds, uint8[] memory signerIdx, bytes[] memory sigs) = _shortlistParts(key);
        cold.commitShortlist(jobId, appIds, signerIdx, sigs, REVIEW_END);
    }

    function _release(uint256 jobId, uint256 appIdx) internal {
        string memory base = _applyPath(jobId, appIdx, "");
        bytes32 appId = _appId(jobId, appIdx);
        _allowFixture(_appPkPath(appIdx), string.concat(base, "releaseSig"), _b32(string.concat(base, "releaseDigest")));
        cold.release(
            appId, _bytes(string.concat(base, "envelope")), T0 + 20000, _bytes(string.concat(base, "releaseSig"))
        );
    }

    function _ack(uint256 jobId, uint256 appIdx, uint256 signerIdx, bool ok) internal {
        string memory key = string.concat(
            "j", vm.toString(jobId), "_a", vm.toString(appIdx), "_s", vm.toString(signerIdx), "_", ok ? "true" : "false"
        );
        string memory base = string.concat("acks/", key);
        string memory jobBase = string.concat("jobs/job", vm.toString(jobId));
        uint256 n = _addrArray(string.concat(jobBase, ".panel")).length;
        string memory pkPath = signerIdx == n ? "actors/employer.pk" : _panelPkPath(signerIdx);
        _allowFixture(pkPath, string.concat(base, ".ackSig"), _b32(string.concat(base, ".ackDigest")));
        cold.ackRelease(_appId(jobId, appIdx), uint8(signerIdx), ok, T0 + 30000, _bytes(string.concat(base, ".ackSig")));
    }

    /// @dev Create job 1, apply `count` times, warp into Review (just past the apply deadline).
    function _job1Review(uint256 count) internal returns (uint64 jobId) {
        jobId = _createJob(1);
        _applyMany(1, count);
        vm.warp(APPLY_END + 1);
    }

    /// @dev Drive a job to the revealed state (all scores committed + revealed,
    ///      shortlist not yet committed). Applied at 100, ready to commit at 200.
    function _job1Revealed() internal returns (uint64 jobId) {
        vm.roll(100);
        jobId = _createJob(1);
        _applyMany(1, 12);
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _revealScore(1, 0);
        _revealScore(1, 1);
        _revealScore(1, 2);
        vm.roll(200);
    }

    /// @dev Drive a job to the committed state using the "j1_full" fixture (job 1).
    ///      Rolls blocks between stages: Foundry does NOT auto-increment
    ///      block.number between calls, so without explicit rolls the commit
    ///      and the release would land in the same block and release() would
    ///      revert BeforeCommit. Applied at 100, committed at 200, releases
    ///      after 300.
    function _job1Committed() internal returns (uint64 jobId) {
        jobId = _job1Revealed();
        _commitShortlistFixture("j1_full");
        vm.roll(300);
    }
}
