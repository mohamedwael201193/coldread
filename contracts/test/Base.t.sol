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

    function setUp() public virtual {
        vm.chainId(9800);
        vm.warp(T0);

        MockPqcVerify verifier = new MockPqcVerify();
        MockPqcKeys keys = new MockPqcKeys();
        vm.etch(VERIFY, address(verifier).code);
        vm.etch(KEYS, address(keys).code);

        Coldread impl = new Coldread();
        vm.etch(COLDREAD_ADDR, address(impl).code);
        cold = Coldread(COLDREAD_ADDR);

        // Register every actor's real ML-DSA-87 key in the mock registry.
        _setKey(_addr("actors.employer.address"), _bytes("actors.employer.pk"));
        for (uint256 i; i < 5; i++) {
            _setKey(_panelAddr(i), _bytes(_panelPkPath(i)));
        }
        for (uint256 i; i < 12; i++) {
            _setKey(_appAddr(i + 1), _bytes(_appPkPath(i + 1)));
        }
        _setKey(_addr("actors.outsider.address"), _bytes("actors.outsider.pk"));
    }

    // ---- fixture JSON access ----
    // The fixture files are split by category so each read stays small:
    // a single 2 MB JSON in a state variable would blow the test gas limit
    // on SSTOREs. Each accessor re-reads its file (cheap: memory only).

    function _fileFor(string memory path) internal pure returns (string memory) {
        bytes memory p = bytes(path);
        if (_hasPrefix(p, "actors.")) return "actors.json";
        if (_hasPrefix(p, "acks.")) return "acks.json";
        if (_hasPrefix(p, "applies.")) return "applies.json";
        if (_hasPrefix(p, "jobs.")) return "jobs.json";
        if (_hasPrefix(p, "scores.")) return "scores.json";
        if (_hasPrefix(p, "shortlists.")) return "shortlists.json";
        if (_hasPrefix(p, "forgeries.")) return "forgeries.json";
        revert("unknown fixture file");
    }

    function _hasPrefix(bytes memory p, string memory prefix) internal pure returns (bool) {
        bytes memory q = bytes(prefix);
        if (p.length < q.length) return false;
        for (uint256 i; i < q.length; i++) {
            if (p[i] != q[i]) return false;
        }
        return true;
    }

    function _json(string memory path) internal view returns (string memory) {
        return vm.readFile(string.concat("test/fixtures/", _fileFor(path)));
    }

    function _addr(string memory path) internal view returns (address) {
        return vm.parseJsonAddress(_json(path), string.concat(".", path));
    }

    function _bytes(string memory path) internal view returns (bytes memory) {
        return vm.parseJsonBytes(_json(path), string.concat(".", path));
    }

    function _b32(string memory path) internal view returns (bytes32) {
        return vm.parseJsonBytes32(_json(path), string.concat(".", path));
    }

    function _uint(string memory path) internal view returns (uint256) {
        return vm.parseJsonUint(_json(path), string.concat(".", path));
    }

    function _panelAddr(uint256 i) internal view returns (address) {
        return _addr(string.concat("actors.panel[", vm.toString(i), "].address"));
    }

    function _panelPkPath(uint256 i) internal pure returns (string memory) {
        return string.concat("actors.panel[", vm.toString(i), "].pk");
    }

    function _appAddr(uint256 i) internal view returns (address) {
        return _addr(string.concat("actors.applicants[", vm.toString(i - 1), "].address"));
    }

    function _appPkPath(uint256 i) internal pure returns (string memory) {
        return string.concat("actors.applicants[", vm.toString(i - 1), "].pk");
    }

    function _applyPath(uint256 jobId, uint256 appIdx, string memory field) internal pure returns (string memory) {
        return string.concat("applies.", string.concat('"', vm.toString(jobId), ":", vm.toString(appIdx), '"'), ".", field);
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
        string memory base = string.concat("jobs.", string.concat('"', vm.toString(jobId), '"'));
        uint256 n = _uint(string.concat(base, ".panel.length"));
        p.employer = _addr("actors.employer.address");
        p.panel = new address[](n);
        p.panelKemHash = new bytes32[](n);
        for (uint256 i; i < n; i++) {
            p.panel[i] = _panelAddr(i);
            p.panelKemHash[i] = _b32(
                string.concat("actors.panel[", vm.toString(i), "].kemHash")
            );
        }
        p.employerKemHash = _b32("actors.employer.kemHash");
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
        p.nonce = 0;
        p.sigDeadline = uint64(_uint(string.concat(base, ".sigDeadline")));
    }

    function _meta(uint256 jobId) internal pure returns (bytes memory) {
        if (jobId == 1) return bytes('{"v":1,"label":"LAB","title":"Coldread lab job 1"}');
        if (jobId == 2) return bytes('{"v":1,"label":"LAB","title":"Coldread lab job 2"}');
        return bytes('{"v":1,"label":"LAB","title":"Coldread lab job 3"}');
    }

    function _createJob(uint256 jobId) internal returns (uint64 id) {
        Coldread.JobParams memory p = _jobParams(jobId);
        string memory base = string.concat("jobs.", string.concat('"', vm.toString(jobId), '"'));
        _allowFixture("actors.employer.pk", string.concat(base, ".createSig"), _b32(string.concat(base, ".createDigest")));
        id = cold.createJob(p, _meta(jobId), _bytes(string.concat(base, ".createSig")));
    }

    function _appId(uint256 jobId, uint256 appIdx) internal view returns (bytes32) {
        return keccak256(abi.encode(uint64(jobId), _appAddr(appIdx)));
    }

    function _apply(uint256 jobId, uint256 appIdx) internal returns (bytes32 appId) {
        string memory base = _applyPath(jobId, appIdx, "");
        _allowFixture(
            _appPkPath(appIdx), string.concat(base, "applySig"), _b32(string.concat(base, "applyDigest"))
        );
        appId = cold.submitApplication(
            uint64(jobId),
            _appAddr(appIdx),
            _bytes(string.concat(base, "skillsEnvelope")),
            _bytes(string.concat(base, "identityCt")),
            _b32(string.concat(base, "kCommit")),
            uint64(_uint(string.concat("jobs.", string.concat('"', vm.toString(jobId), '"'), ".applyDeadline"))),
            _bytes(string.concat(base, "applySig"))
        );
    }

    function _applyMany(uint256 jobId, uint256 count) internal {
        for (uint256 i = 1; i <= count; i++) {
            _apply(jobId, i);
        }
    }

    function _commitScore(uint256 jobId, uint256 memberIdx) internal {
        string memory base = string.concat(
            "scores.", string.concat('"', vm.toString(jobId), ":", vm.toString(memberIdx), '"')
        );
        _allowFixture(
            _panelPkPath(memberIdx), string.concat(base, ".commitSig"), _b32(string.concat(base, ".commitDigest"))
        );
        cold.commitScores(
            uint64(jobId),
            uint8(memberIdx),
            _b32(string.concat(base, ".commitHash")),
            uint64(_uint(string.concat("jobs.", string.concat('"', vm.toString(jobId), '"'), ".applyDeadline")))
                + uint64(_uint(string.concat("jobs.", string.concat('"', vm.toString(jobId), '"'), ".scoreCommitWindow"))),
            _bytes(string.concat(base, ".commitSig"))
        );
    }

    function _revealScore(uint256 jobId, uint256 memberIdx) internal {
        string memory base = string.concat(
            "scores.", string.concat('"', vm.toString(jobId), ":", vm.toString(memberIdx), '"')
        );
        cold.revealScores(uint64(jobId), uint8(memberIdx), _bytes(string.concat(base, ".doc")), _b32(string.concat(base, ".salt")));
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

    function _commitShortlistFixture(string memory key) internal {
        string memory base = string.concat("shortlists.", string.concat('"', key, '"'));
        uint256 jobId = _uint(string.concat(base, ".jobId"));
        uint256 nSigners = _uint(string.concat(base, ".signerIdxs.length"));
        uint256 nApps = _uint(string.concat(base, ".appIdxs.length"));
        uint256[] memory appIdxs = new uint256[](nApps);
        for (uint256 i; i < nApps; i++) {
            appIdxs[i] = _uint(string.concat(base, ".appIdxs[", vm.toString(i), "]"));
        }
        bytes32[] memory appIds = _shortlistAppIds(jobId, appIdxs);
        uint8[] memory signerIdx = new uint8[](nSigners);
        bytes[] memory sigs = new bytes[](nSigners);
        for (uint256 i; i < nSigners; i++) {
            uint256 s = _uint(string.concat(base, ".signerIdxs[", vm.toString(i), "]"));
            signerIdx[i] = uint8(s);
            string memory sigPath = string.concat(base, ".sigs.", string.concat('"', vm.toString(s), '"'));
            sigs[i] = _bytes(sigPath);
            _allow(_bytes(_panelPkPath(s)), sigs[i], PqcLib.pqMessage(_b32(string.concat(base, ".shortDigest"))));
        }
        cold.commitShortlist(uint64(jobId), appIds, signerIdx, sigs, REVIEW_END);
    }

    function _release(uint256 jobId, uint256 appIdx) internal {
        string memory base = _applyPath(jobId, appIdx, "");
        bytes32 appId = _appId(jobId, appIdx);
        _allowFixture(_appPkPath(appIdx), string.concat(base, "releaseSig"), _b32(string.concat(base, "releaseDigest")));
        cold.release(appId, _bytes(string.concat(base, "envelope")), T0 + 20000, _bytes(string.concat(base, "releaseSig")));
    }

    function _ack(uint256 jobId, uint256 appIdx, uint256 signerIdx, bool ok) internal {
        string memory key = string.concat(
            '"', vm.toString(jobId), ":", vm.toString(appIdx), ":", vm.toString(signerIdx), ":", ok ? "true" : "false", '"'
        );
        string memory base = string.concat("acks.", key);
        uint256 n = _uint(string.concat("jobs.", string.concat('"', vm.toString(jobId), '"'), ".panel.length"));
        string memory pkPath = signerIdx == n ? "actors.employer.pk" : _panelPkPath(signerIdx);
        _allowFixture(pkPath, string.concat(base, ".ackSig"), _b32(string.concat(base, ".ackDigest")));
        cold.ackRelease(_appId(jobId, appIdx), uint8(signerIdx), ok, T0 + 30000, _bytes(string.concat(base, ".ackSig")));
    }

    /// @dev Drive a job to the committed state using the "1:full" fixture (job 1).
    function _job1Committed() internal returns (uint64 jobId) {
        jobId = _createJob(1);
        _applyMany(1, 12);
        vm.warp(APPLY_END + 1);
        _commitScore(1, 0);
        _commitScore(1, 1);
        _commitScore(1, 2);
        _revealScore(1, 0);
        _revealScore(1, 1);
        _revealScore(1, 2);
        _commitShortlistFixture("1:full");
    }
}
