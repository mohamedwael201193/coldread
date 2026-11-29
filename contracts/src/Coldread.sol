// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PqcLib} from "./PqcLib.sol";

/// @title Coldread
/// @notice Blind hiring on QoreChain Diana: candidates apply from throwaway
///         keys with skills sealed to an independent panel and identity locked
///         under a key only they hold. The panel commits scores blind
///         (commit-then-reveal), then signs a capped shortlist with ML-DSA-87.
///         Only shortlisted candidates may release who they are.
/// @dev Ownerless, moneyless, no upgrade, no value handling. Every state
///      change is authorised by an ML-DSA-87 signature over a domain-separated
///      digest; `msg.sender` is never used for authorisation (the relayer's
///      identity is irrelevant). Precompile calls go through PqcLib and fail
///      closed.
contract Coldread {
    using PqcLib for bytes;

    uint8 internal constant MIN_PANEL = 3;
    uint8 internal constant MAX_PANEL = 5;
    uint8 internal constant MAX_SHORTLIST_CEILING = 10;
    uint16 internal constant MAX_APPLICATIONS_CEILING = 250;
    uint64 internal constant MIN_PERIOD = 60;
    uint64 internal constant MAX_REVEAL_WINDOW = 30 days;
    uint256 internal constant MAX_META = 8 * 1024;
    uint256 internal constant MAX_SKILLS_ENV = 16 * 1024;
    uint256 internal constant MIN_ID_CT = 64;
    uint256 internal constant MAX_ID_CT = 10 * 1024;
    uint256 internal constant MAX_RELEASE_ENV = 14 * 1024;
    uint256 internal constant MAX_SCORES_DOC = 32 * 1024;
    uint256 internal constant ENTRY_MIN = 1632;
    uint256 internal constant ENVELOPE_FIXED = 56;

    bytes32 internal constant TAG_CREATE = keccak256("coldread/createJob/v1");
    bytes32 internal constant TAG_APPLY = keccak256("coldread/apply/v1");
    bytes32 internal constant TAG_WITHDRAW = keccak256("coldread/withdraw/v1");
    bytes32 internal constant TAG_SCORE_COMMIT = keccak256("coldread/scoreCommit/v1");
    bytes32 internal constant TAG_SCORE_DOC = keccak256("coldread/scoreDoc/v1");
    bytes32 internal constant TAG_SHORTLIST = keccak256("coldread/shortlist/v1");
    bytes32 internal constant TAG_RELEASE = keccak256("coldread/release/v1");
    bytes32 internal constant TAG_ACK = keccak256("coldread/ack/v1");

    enum AppStatus {
        None,
        Applied,
        Withdrawn,
        Shortlisted,
        Released
    }
    enum JobState {
        None,
        Open,
        Review,
        Committed,
        RevealClosed,
        Expired
    }

    struct Job {
        address employer;
        bytes32 employerPkHash;
        bytes32 employerKemHash;
        uint8 n;
        uint8 k;
        uint8 maxShortlist;
        uint16 minApplicants;
        uint16 maxApplications;
        uint64 applyDeadline;
        uint64 scoreCommitWindow;
        uint64 reviewDeadline;
        uint64 revealWindow;
        bytes32 metaHash;
        address panelMultisig;
        uint64 createdBlock;
        uint16 applicationCount;
        uint16 activeCount;
        uint8 shortlistCount;
        uint8 commitCount;
        uint8 revealCount;
        bool committed;
        uint64 committedBlock;
        uint64 committedAt;
        uint64 revealDeadline;
        bytes32 shortlistHash;
        bool expiredMarked;
    }

    struct App {
        address applicant;
        uint64 jobId;
        bytes32 skillsHash;
        bytes32 identityHash;
        bytes32 kCommit;
        uint64 appliedBlock;
        uint64 appliedAt;
        AppStatus status;
        bytes32 envHash;
        uint64 releasedBlock;
        uint64 releasedAt;
    }

    struct JobParams {
        address employer;
        address[] panel;
        bytes32[] panelKemHash;
        bytes32 employerKemHash;
        uint8 threshold;
        uint8 maxShortlist;
        uint16 minApplicants;
        uint16 maxApplications;
        uint64 applyDeadline;
        uint64 scoreCommitWindow;
        uint64 reviewDeadline;
        uint64 revealWindow;
        bytes32 metaHash;
        address panelMultisig;
        uint256 nonce;
        uint64 sigDeadline;
    }

    mapping(uint64 => Job) internal jobs;
    mapping(uint64 => address[]) internal _panel;
    mapping(uint64 => bytes32[]) internal _panelPkHash;
    mapping(uint64 => bytes32[]) internal _panelKemHash;
    mapping(uint64 => bytes32[]) internal _scoreCommitHash;
    mapping(uint64 => bytes32[]) internal _scoresHash;
    mapping(bytes32 => App) internal apps;
    mapping(uint64 => bytes32[]) internal _jobApps;
    mapping(address => uint256) public employerNonce;
    mapping(bytes32 => mapping(uint8 => uint8)) public acks;
    // NOTE: no initializer — the first job id must be 1 even when the
    // runtime code is etched onto an address with zeroed storage (the test
    // harness does this), so the id is assigned by pre-increment.
    uint64 public nextJobId;

    event JobCreated(
        uint64 indexed jobId,
        address indexed employer,
        address[] panel,
        uint8 threshold,
        uint8 maxShortlist,
        uint16 minApplicants,
        uint16 maxApplications,
        uint64 applyDeadline,
        uint64 scoreCommitWindow,
        uint64 reviewDeadline,
        uint64 revealWindow,
        bytes32 metaHash,
        bytes32[] panelKemHash,
        bytes32 employerKemHash,
        bytes32[] panelPkHash,
        bytes32 employerPkHash,
        address panelMultisig,
        uint64 atBlock,
        bytes meta
    );
    event ApplicationSubmitted(
        uint64 indexed jobId,
        bytes32 indexed appId,
        address indexed applicant,
        bytes32 skillsHash,
        bytes32 identityHash,
        bytes32 kCommit,
        uint64 atBlock,
        bytes skillsEnvelope,
        bytes identityCt
    );
    event ApplicationWithdrawn(uint64 indexed jobId, bytes32 indexed appId, uint64 atBlock);
    event ScoresCommitted(
        uint64 indexed jobId, uint8 indexed memberIdx, address member, bytes32 commitHash, uint64 atBlock
    );
    event ScoresRevealed(
        uint64 indexed jobId, uint8 indexed memberIdx, address member, bytes32 docHash, uint64 atBlock, bytes doc
    );
    event ShortlistCommitted(
        uint64 indexed jobId,
        bytes32 shortlistHash,
        bytes32[] appIds,
        bytes32 scoresRoot,
        uint8[] signerIdx,
        uint64 atBlock,
        uint64 revealDeadline
    );
    event KeyReleased(uint64 indexed jobId, bytes32 indexed appId, bytes32 envHash, uint64 atBlock, bytes envelope);
    event ReleaseAcked(bytes32 indexed appId, uint8 indexed signerIdx, bool ok, uint64 atBlock);
    event JobExpired(uint64 indexed jobId, uint64 atBlock);

    error PanelSize();
    error PanelDuplicate();
    error EmployerInPanel();
    error PanelKeyReuse();
    error KemHashInvalid();
    error BadThreshold();
    error BadShortlistCap();
    error BadMinApplicants();
    error BadMaxApplications();
    error BadDeadlines();
    error MetaTooLarge();
    error MetaHashMismatch();
    error KeyNotUsable(address who, uint8 code);
    error NonceUsed();
    error SigExpired();
    error BadSignature(address who);
    error UnknownJob();
    error NotOpen();
    error NotInReview();
    error AlreadyCommitted();
    error AlreadyApplied();
    error TooManyApplications();
    error ApplicantIsPanelOrEmployer();
    error BadSize(uint8 field);
    error UnknownApp();
    error NotApplied();
    /// @dev Withdrawals close once k panel members have revealed scores: from then on the
    ///      shortlist digest (which carries activeCount) can be signed, and a withdrawal
    ///      must not be able to invalidate collected signatures.
    error WithdrawLocked();
    error NotShortlisted();
    error BeforeCommit();
    error RevealWindowClosed();
    error NotEnoughApplicants();
    error ShortlistTooLarge();
    error ShortlistEmpty();
    error NotAscending();
    error NotJobApp();
    error NotEnoughScores();
    error NotEnoughSigners();
    error SignerNotAscending();
    error NotPanelMember();
    error ScoresNotRevealed(address member);
    error CommitWindowClosed();
    error AlreadyCommittedScores();
    error NoCommit();
    error RevealNotOpen();
    error ScoresAlreadyRevealed();
    error CommitMismatch();
    error AlreadyAcked();
    error BadAckSigner();
    error NotReleased();
    error NotExpired();
    error AlreadyMarked();

    /// @notice The two PQ precompile addresses (lowercase literals).
    function precompiles() external pure returns (address verifyPrecompile, address keysPrecompile) {
        return (0x0000000000000000000000000000000000000a01, 0x0000000000000000000000000000000000000a02);
    }

    /// @notice Derived state of a job from timestamps and the commit flag.
    function stateOf(uint64 jobId) public view returns (JobState) {
        Job storage job = jobs[jobId];
        if (job.employer == address(0)) return JobState.None;
        uint64 t = uint64(block.timestamp);
        if (job.committed) {
            return t <= job.revealDeadline ? JobState.Committed : JobState.RevealClosed;
        }
        if (t <= job.applyDeadline) return JobState.Open;
        if (t <= job.reviewDeadline) return JobState.Review;
        return JobState.Expired;
    }

    /// @notice Create a job with a fixed panel, threshold, caps and deadlines.
    /// @param p Job parameters (panel, hashes, caps, deadlines, nonce).
    /// @param meta Public job metadata JSON (<= 8 KB); its hash must equal p.metaHash.
    /// @param employerSig ML-DSA-87 signature by the employer over D_CREATE.
    /// @return jobId The new job id (first id is 1).
    function createJob(JobParams calldata p, bytes calldata meta, bytes calldata employerSig)
        external
        returns (uint64 jobId)
    {
        if (block.timestamp > p.sigDeadline) revert SigExpired();
        if (p.nonce != employerNonce[p.employer]) revert NonceUsed();
        employerNonce[p.employer] = p.nonce + 1;

        if (meta.length > MAX_META) revert MetaTooLarge();
        if (keccak256(meta) != p.metaHash) revert MetaHashMismatch();
        _checkJobParams(p);

        (bytes32 employerPkHash, bytes32[] memory panelPkHash) = _checkJobKeys(p);

        bytes32 paramsHash = _paramsHash(p);
        bytes32 digest = digestCreate(p.employer, p.nonce, p.sigDeadline, paramsHash);
        if (!PqcLib.verifyForKey(p.employer, employerPkHash, PqcLib.pqMessage(digest), employerSig)) {
            revert BadSignature(p.employer);
        }

        jobId = ++nextJobId;
        _storeJob(jobId, p, employerPkHash, panelPkHash);
        _emitJobCreated(jobId, p, meta, employerPkHash, panelPkHash);
    }

    /// @dev JobCreated emission, split out to keep createJob's stack shallow.
    function _emitJobCreated(
        uint64 jobId,
        JobParams calldata p,
        bytes calldata meta,
        bytes32 employerPkHash,
        bytes32[] memory panelPkHash
    ) internal {
        emit JobCreated(
            jobId,
            p.employer,
            p.panel,
            p.threshold,
            p.maxShortlist,
            p.minApplicants,
            p.maxApplications,
            p.applyDeadline,
            p.scoreCommitWindow,
            p.reviewDeadline,
            p.revealWindow,
            p.metaHash,
            p.panelKemHash,
            p.employerKemHash,
            panelPkHash,
            employerPkHash,
            p.panelMultisig,
            uint64(block.number),
            meta
        );
    }

    /// @dev Steps 3-4 of createJob: panel size, threshold, caps, deadlines.
    function _checkJobParams(JobParams calldata p) internal view {
        uint256 n = p.panel.length;
        if (n < MIN_PANEL || n > MAX_PANEL || p.panelKemHash.length != n) revert PanelSize();
        if (p.threshold < 2 || p.threshold > n || 2 * uint256(p.threshold) <= n) revert BadThreshold();
        if (p.maxShortlist < 1 || p.maxShortlist > MAX_SHORTLIST_CEILING) revert BadShortlistCap();
        if (p.minApplicants < uint16(p.maxShortlist) + 1) revert BadMinApplicants();
        if (p.minApplicants > p.maxApplications || p.maxApplications > MAX_APPLICATIONS_CEILING) {
            revert BadMaxApplications();
        }
        if (
            p.applyDeadline < block.timestamp + MIN_PERIOD || p.scoreCommitWindow < MIN_PERIOD
                || uint256(p.applyDeadline) + uint256(p.scoreCommitWindow) + MIN_PERIOD > p.reviewDeadline
                || p.revealWindow < MIN_PERIOD || p.revealWindow > MAX_REVEAL_WINDOW
        ) revert BadDeadlines();
    }

    /// @dev Step 5 of createJob: employer + panel key checks and pinning.
    /// @return employerPkHash keccak256 of the employer's registered key.
    /// @return panelPkHash keccak256 of each panel member's registered key.
    function _checkJobKeys(JobParams calldata p)
        internal
        view
        returns (bytes32 employerPkHash, bytes32[] memory panelPkHash)
    {
        (PqcLib.KeyCheck ecode, bytes memory epk) = PqcLib.checkKey(p.employer, bytes32(0));
        if (ecode != PqcLib.KeyCheck.Ok) revert KeyNotUsable(p.employer, uint8(ecode));
        employerPkHash = keccak256(epk);
        if (p.employerKemHash == bytes32(0)) revert KemHashInvalid();

        uint256 n = p.panel.length;
        panelPkHash = new bytes32[](n);
        for (uint256 i; i < n; i++) {
            address member = p.panel[i];
            if (member == address(0)) revert PanelSize();
            if (member == p.employer) revert EmployerInPanel();
            for (uint256 j; j < i; j++) {
                if (p.panel[j] == member) revert PanelDuplicate();
            }
            (PqcLib.KeyCheck mcode, bytes memory mpk) = PqcLib.checkKey(member, bytes32(0));
            if (mcode != PqcLib.KeyCheck.Ok) revert KeyNotUsable(member, uint8(mcode));
            bytes32 pkHash = keccak256(mpk);
            if (pkHash == employerPkHash) revert PanelKeyReuse();
            for (uint256 j; j < i; j++) {
                if (panelPkHash[j] == pkHash) revert PanelKeyReuse();
            }
            panelPkHash[i] = pkHash;
            if (p.panelKemHash[i] == bytes32(0) || p.panelKemHash[i] == p.employerKemHash) {
                revert KemHashInvalid();
            }
            for (uint256 j; j < i; j++) {
                if (p.panelKemHash[j] == p.panelKemHash[i]) revert KemHashInvalid();
            }
        }
    }

    /// @dev Step 7 of createJob: store the job and initialise per-member arrays.
    function _storeJob(uint64 jobId, JobParams calldata p, bytes32 employerPkHash, bytes32[] memory panelPkHash)
        internal
    {
        Job storage job = jobs[jobId];
        job.employer = p.employer;
        job.employerPkHash = employerPkHash;
        job.employerKemHash = p.employerKemHash;
        job.n = uint8(p.panel.length);
        job.k = p.threshold;
        job.maxShortlist = p.maxShortlist;
        job.minApplicants = p.minApplicants;
        job.maxApplications = p.maxApplications;
        job.applyDeadline = p.applyDeadline;
        job.scoreCommitWindow = p.scoreCommitWindow;
        job.reviewDeadline = p.reviewDeadline;
        job.revealWindow = p.revealWindow;
        job.metaHash = p.metaHash;
        job.panelMultisig = p.panelMultisig;
        job.createdBlock = uint64(block.number);

        for (uint256 i; i < p.panel.length; i++) {
            _panel[jobId].push(p.panel[i]);
            _panelPkHash[jobId].push(panelPkHash[i]);
            _panelKemHash[jobId].push(p.panelKemHash[i]);
            _scoreCommitHash[jobId].push(bytes32(0));
            _scoresHash[jobId].push(bytes32(0));
        }
    }

    /// @notice Apply to an open job from a throwaway account.
    /// @dev Named `submitApplication` (not `apply`): `apply` is a reserved
    ///      keyword in solc 0.8.28 and does not compile. The signed digest
    ///      tag stays `coldread/apply/v1`.
    /// @return appId keccak256(abi.encode(jobId, applicant)).
    function submitApplication(
        uint64 jobId,
        address applicant,
        bytes calldata skillsEnvelope,
        bytes calldata identityCt,
        bytes32 kCommit,
        uint64 sigDeadline,
        bytes calldata sig
    ) external returns (bytes32 appId) {
        Job storage job = jobs[jobId];
        if (job.employer == address(0)) revert UnknownJob();
        if (stateOf(jobId) != JobState.Open) revert NotOpen();
        if (block.timestamp > sigDeadline) revert SigExpired();

        uint256 n = job.n;
        for (uint256 i; i < n; i++) {
            if (applicant == _panel[jobId][i] || applicant == job.employer) {
                revert ApplicantIsPanelOrEmployer();
            }
        }
        if (job.applicationCount >= job.maxApplications) revert TooManyApplications();
        if (skillsEnvelope.length < ENVELOPE_FIXED + n * ENTRY_MIN || skillsEnvelope.length > MAX_SKILLS_ENV) {
            revert BadSize(1);
        }
        if (identityCt.length < MIN_ID_CT || identityCt.length > MAX_ID_CT) revert BadSize(2);
        if (kCommit == bytes32(0)) revert BadSize(3);

        appId = keccak256(abi.encode(jobId, applicant));
        if (apps[appId].status != AppStatus.None) revert AlreadyApplied();

        bytes32 skillsHash = keccak256(skillsEnvelope);
        bytes32 identityHash = keccak256(identityCt);
        _verifyApplySig(jobId, applicant, skillsHash, identityHash, kCommit, sigDeadline, sig);

        App storage app = apps[appId];
        app.applicant = applicant;
        app.jobId = jobId;
        app.skillsHash = skillsHash;
        app.identityHash = identityHash;
        app.kCommit = kCommit;
        app.appliedBlock = uint64(block.number);
        app.appliedAt = uint64(block.timestamp);
        app.status = AppStatus.Applied;

        job.applicationCount++;
        job.activeCount++;
        _jobApps[jobId].push(appId);

        emit ApplicationSubmitted(
            jobId, appId, applicant, skillsHash, identityHash, kCommit, uint64(block.number), skillsEnvelope, identityCt
        );
    }

    /// @dev Applicant key + signature check for submitApplication (split out
    ///      to keep the caller's stack shallow).
    function _verifyApplySig(
        uint64 jobId,
        address applicant,
        bytes32 skillsHash,
        bytes32 identityHash,
        bytes32 kCommit,
        uint64 sigDeadline,
        bytes calldata sig
    ) internal view {
        (PqcLib.KeyCheck code, bytes memory pk) = PqcLib.checkKey(applicant, bytes32(0));
        if (code != PqcLib.KeyCheck.Ok) revert KeyNotUsable(applicant, uint8(code));
        bytes32 digest = digestApply(jobId, applicant, skillsHash, identityHash, kCommit, sigDeadline);
        if (!PqcLib.verify(pk, sig, PqcLib.pqMessage(digest))) revert BadSignature(applicant);
    }

    /// @notice Withdraw an application any time before the job commits.
    function withdraw(bytes32 appId, uint64 sigDeadline, bytes calldata sig) external {
        App storage app = apps[appId];
        if (app.status == AppStatus.None) revert UnknownApp();
        Job storage job = jobs[app.jobId];
        if (job.committed) revert AlreadyCommitted();
        if (block.timestamp > job.reviewDeadline) revert NotInReview();
        if (app.status != AppStatus.Applied) revert NotApplied();
        if (job.revealCount >= job.k) revert WithdrawLocked();
        if (block.timestamp > sigDeadline) revert SigExpired();

        (PqcLib.KeyCheck code, bytes memory pk) = PqcLib.checkKey(app.applicant, bytes32(0));
        if (code != PqcLib.KeyCheck.Ok) revert KeyNotUsable(app.applicant, uint8(code));
        bytes32 digest = digestWithdraw(appId, sigDeadline);
        if (!PqcLib.verify(pk, sig, PqcLib.pqMessage(digest))) revert BadSignature(app.applicant);

        app.status = AppStatus.Withdrawn;
        job.activeCount--;

        emit ApplicationWithdrawn(app.jobId, appId, uint64(block.number));
    }

    /// @notice Commit a hash of one panel member's scores (blind: nothing is
    ///         public yet). Allowed only inside the commit window.
    function commitScores(uint64 jobId, uint8 memberIdx, bytes32 commitHash, uint64 sigDeadline, bytes calldata sig)
        external
    {
        Job storage job = jobs[jobId];
        if (job.employer == address(0)) revert UnknownJob();
        if (stateOf(jobId) != JobState.Review) revert NotInReview();
        if (block.timestamp > uint256(job.applyDeadline) + uint256(job.scoreCommitWindow)) {
            revert CommitWindowClosed();
        }
        if (memberIdx >= job.n) revert NotPanelMember();
        if (commitHash == bytes32(0)) revert BadSize(4);
        if (_scoreCommitHash[jobId][memberIdx] != bytes32(0)) revert AlreadyCommittedScores();
        if (block.timestamp > sigDeadline) revert SigExpired();

        address member = _panel[jobId][memberIdx];
        bytes32 digest = digestScoreCommit(jobId, memberIdx, member, commitHash, sigDeadline);
        if (!PqcLib.verifyForKey(member, _panelPkHash[jobId][memberIdx], PqcLib.pqMessage(digest), sig)) {
            revert BadSignature(member);
        }

        _scoreCommitHash[jobId][memberIdx] = commitHash;
        job.commitCount++;

        emit ScoresCommitted(jobId, memberIdx, member, commitHash, uint64(block.number));
    }

    /// @notice Reveal a committed score document. Anyone may submit it; the
    ///         reveal only opens once every member committed or the commit
    ///         window ended, and only if at least k committed.
    function revealScores(uint64 jobId, uint8 memberIdx, bytes calldata doc, bytes32 salt) external {
        Job storage job = jobs[jobId];
        if (job.employer == address(0)) revert UnknownJob();
        if (stateOf(jobId) != JobState.Review) revert NotInReview();
        if (memberIdx >= job.n) revert NotPanelMember();
        bytes32 commitHash = _scoreCommitHash[jobId][memberIdx];
        if (commitHash == bytes32(0)) revert NoCommit();
        if (_scoresHash[jobId][memberIdx] != bytes32(0)) revert ScoresAlreadyRevealed();
        if (!(job.commitCount == job.n
                    || block.timestamp > uint256(job.applyDeadline) + uint256(job.scoreCommitWindow))) {
            revert RevealNotOpen();
        }
        if (job.commitCount < job.k) revert RevealNotOpen();
        if (doc.length > MAX_SCORES_DOC) revert BadSize(5);
        if (keccak256(abi.encode(TAG_SCORE_DOC, jobId, memberIdx, keccak256(doc), salt)) != commitHash) {
            revert CommitMismatch();
        }

        _scoresHash[jobId][memberIdx] = keccak256(doc);
        job.revealCount++;

        emit ScoresRevealed(jobId, memberIdx, _panel[jobId][memberIdx], keccak256(doc), uint64(block.number), doc);
    }

    /// @notice Commit the shortlist with at least k panel signatures from
    ///         members who revealed scores. One commit per job, ever.
    function commitShortlist(
        uint64 jobId,
        bytes32[] calldata appIds,
        uint8[] calldata signerIdx,
        bytes[] calldata sigs,
        uint64 sigDeadline
    ) external {
        Job storage job = jobs[jobId];
        if (job.employer == address(0)) revert UnknownJob();
        if (job.committed) revert AlreadyCommitted();
        if (stateOf(jobId) != JobState.Review) revert NotInReview();
        if (block.timestamp > sigDeadline) revert SigExpired();
        if (job.activeCount < job.minApplicants) revert NotEnoughApplicants();
        if (appIds.length == 0) revert ShortlistEmpty();
        if (appIds.length > job.maxShortlist) revert ShortlistTooLarge();
        for (uint256 i; i < appIds.length; i++) {
            if (i > 0 && uint256(appIds[i]) <= uint256(appIds[i - 1])) revert NotAscending();
            App storage app = apps[appIds[i]];
            if (app.jobId != jobId || app.status == AppStatus.None) revert NotJobApp();
            if (app.status != AppStatus.Applied) revert NotApplied();
        }
        if (job.revealCount < job.k) revert NotEnoughScores();
        if (signerIdx.length != sigs.length || signerIdx.length < job.k) revert NotEnoughSigners();
        for (uint256 i; i < signerIdx.length; i++) {
            if (i > 0 && signerIdx[i] <= signerIdx[i - 1]) revert SignerNotAscending();
            if (signerIdx[i] >= job.n) revert NotPanelMember();
            if (_scoresHash[jobId][signerIdx[i]] == bytes32(0)) {
                revert ScoresNotRevealed(_panel[jobId][signerIdx[i]]);
            }
        }

        bytes32 scoresRoot = _scoresRoot(jobId);
        bytes32 digest =
            digestShortlist(jobId, job.activeCount, keccak256(abi.encodePacked(appIds)), scoresRoot, sigDeadline);
        for (uint256 i; i < signerIdx.length; i++) {
            address member = _panel[jobId][signerIdx[i]];
            if (!PqcLib.verifyForKey(member, _panelPkHash[jobId][signerIdx[i]], PqcLib.pqMessage(digest), sigs[i])) {
                revert BadSignature(member);
            }
        }

        job.committed = true;
        job.committedBlock = uint64(block.number);
        job.committedAt = uint64(block.timestamp);
        job.revealDeadline = uint64(block.timestamp) + job.revealWindow;
        job.shortlistHash = keccak256(abi.encodePacked(appIds));
        job.shortlistCount = uint8(appIds.length);
        for (uint256 i; i < appIds.length; i++) {
            apps[appIds[i]].status = AppStatus.Shortlisted;
        }

        emit ShortlistCommitted(
            jobId, job.shortlistHash, appIds, scoresRoot, signerIdx, uint64(block.number), job.revealDeadline
        );
    }

    /// @notice Release the identity key K (sealed envelope) for a shortlisted
    ///         application, strictly after the commit block and before the
    ///         reveal deadline.
    function release(bytes32 appId, bytes calldata envelope, uint64 sigDeadline, bytes calldata sig) external {
        App storage app = apps[appId];
        if (app.status == AppStatus.None) revert UnknownApp();
        Job storage job = jobs[app.jobId];
        if (!job.committed) revert BeforeCommit();
        if (app.status != AppStatus.Shortlisted) revert NotShortlisted();
        if (block.timestamp > job.revealDeadline) revert RevealWindowClosed();
        if (block.number <= job.committedBlock) revert BeforeCommit();
        if (block.timestamp > sigDeadline) revert SigExpired();

        uint256 n = job.n;
        if (envelope.length < ENVELOPE_FIXED + (n + 1) * ENTRY_MIN || envelope.length > MAX_RELEASE_ENV) {
            revert BadSize(6);
        }

        (PqcLib.KeyCheck code, bytes memory pk) = PqcLib.checkKey(app.applicant, bytes32(0));
        if (code != PqcLib.KeyCheck.Ok) revert KeyNotUsable(app.applicant, uint8(code));
        bytes32 envHash = keccak256(envelope);
        bytes32 digest = digestRelease(appId, app.kCommit, envHash, sigDeadline);
        if (!PqcLib.verify(pk, sig, PqcLib.pqMessage(digest))) revert BadSignature(app.applicant);

        app.status = AppStatus.Released;
        app.envHash = envHash;
        app.releasedBlock = uint64(block.number);
        app.releasedAt = uint64(block.timestamp);

        emit KeyReleased(app.jobId, appId, envHash, uint64(block.number), envelope);
    }

    /// @notice A panel member (index < n) or the employer (index == n) acks a
    ///         release: `ok` means the released K matches `kCommit` and opens
    ///         the identity ciphertext. Evidence only, not a state gate.
    function ackRelease(bytes32 appId, uint8 signerIdx, bool ok, uint64 sigDeadline, bytes calldata sig) external {
        App storage app = apps[appId];
        if (app.status == AppStatus.None) revert UnknownApp();
        if (app.status != AppStatus.Released) revert NotReleased();
        Job storage job = jobs[app.jobId];
        if (signerIdx > job.n) revert BadAckSigner();
        if (acks[appId][signerIdx] != 0) revert AlreadyAcked();
        if (block.timestamp > sigDeadline) revert SigExpired();

        address signer;
        bytes32 pkHash;
        if (signerIdx == job.n) {
            signer = job.employer;
            pkHash = job.employerPkHash;
        } else {
            signer = _panel[app.jobId][signerIdx];
            pkHash = _panelPkHash[app.jobId][signerIdx];
        }
        bytes32 digest = digestAck(appId, app.envHash, signerIdx, ok, sigDeadline);
        if (!PqcLib.verifyForKey(signer, pkHash, PqcLib.pqMessage(digest), sig)) {
            revert BadSignature(signer);
        }

        acks[appId][signerIdx] = ok ? 1 : 2;
        emit ReleaseAcked(appId, signerIdx, ok, uint64(block.number));
    }

    /// @notice Mark an expired job (permissionless, emits once for indexers).
    function markExpired(uint64 jobId) external {
        Job storage job = jobs[jobId];
        if (job.employer == address(0)) revert UnknownJob();
        if (stateOf(jobId) != JobState.Expired) revert NotExpired();
        if (job.expiredMarked) revert AlreadyMarked();
        job.expiredMarked = true;
        emit JobExpired(jobId, uint64(block.number));
    }

    /// @notice Whether an application can ever be released, and why not.
    /// @return revealable False when never revealable.
    /// @return reason 0 none, 1 rejected (job committed), 2 withdrawn,
    ///         3 job expired, 4 shortlist lapsed.
    function neverRevealable(bytes32 appId) external view returns (bool revealable, uint8 reason) {
        App storage app = apps[appId];
        if (app.status == AppStatus.None) return (false, 0);
        if (app.status == AppStatus.Withdrawn) return (true, 2);
        Job storage job = jobs[app.jobId];
        if (app.status == AppStatus.Applied && job.committed) return (true, 1);
        if (app.status == AppStatus.Shortlisted && block.timestamp > job.revealDeadline) return (true, 4);
        if (app.status == AppStatus.Applied && stateOf(app.jobId) == JobState.Expired) return (true, 3);
        return (false, 0);
    }

    /// @notice Ordering proof: applied, committed and released blocks.
    /// @return appliedBlock Block the application was submitted in.
    /// @return committedBlock Block the shortlist was committed in.
    /// @return releasedBlock Block the key was released in.
    /// @return ok True only when the release block is strictly after the
    ///         commit block (and both exist).
    function orderingProof(bytes32 appId)
        external
        view
        returns (uint64 appliedBlock, uint64 committedBlock, uint64 releasedBlock, bool ok)
    {
        App storage app = apps[appId];
        Job storage job = jobs[app.jobId];
        return (
            app.appliedBlock,
            job.committedBlock,
            app.releasedBlock,
            job.committed && app.status == AppStatus.Released && app.releasedBlock > job.committedBlock
        );
    }

    function getJob(uint64 jobId) external view returns (Job memory) {
        return jobs[jobId];
    }

    function getApp(bytes32 appId) external view returns (App memory) {
        return apps[appId];
    }

    function panelOf(uint64 jobId)
        external
        view
        returns (address[] memory panel, bytes32[] memory pkHash, bytes32[] memory kemHash)
    {
        return (_panel[jobId], _panelPkHash[jobId], _panelKemHash[jobId]);
    }

    function scoreStatus(uint64 jobId) external view returns (bytes32[] memory commits, bytes32[] memory docs) {
        return (_scoreCommitHash[jobId], _scoresHash[jobId]);
    }

    function jobAppIds(uint64 jobId, uint256 offset, uint256 limit) external view returns (bytes32[] memory out) {
        bytes32[] storage all = _jobApps[jobId];
        if (offset >= all.length) return new bytes32[](0);
        uint256 end = offset + limit;
        if (end > all.length) end = all.length;
        out = new bytes32[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            out[i - offset] = all[i];
        }
    }

    // ---- Digest helpers (the exact bytes clients sign) ----

    function paramsHashOf(JobParams calldata p) external pure returns (bytes32) {
        return _paramsHash(p);
    }

    function _paramsHash(JobParams calldata p) internal pure returns (bytes32) {
        return keccak256(
            abi.encode(
                p.panel,
                p.panelKemHash,
                p.employerKemHash,
                p.threshold,
                p.maxShortlist,
                p.minApplicants,
                p.maxApplications,
                p.applyDeadline,
                p.scoreCommitWindow,
                p.reviewDeadline,
                p.revealWindow,
                p.metaHash,
                p.panelMultisig
            )
        );
    }

    function digestCreate(address employer, uint256 nonce, uint64 sigDeadline, bytes32 paramsHash)
        public
        view
        returns (bytes32)
    {
        return keccak256(abi.encode(TAG_CREATE, block.chainid, address(this), employer, nonce, sigDeadline, paramsHash));
    }

    function digestApply(
        uint64 jobId,
        address applicant,
        bytes32 skillsHash,
        bytes32 identityHash,
        bytes32 kCommit,
        uint64 sigDeadline
    ) public view returns (bytes32) {
        return keccak256(
            abi.encode(
                TAG_APPLY,
                block.chainid,
                address(this),
                jobId,
                applicant,
                skillsHash,
                identityHash,
                kCommit,
                sigDeadline
            )
        );
    }

    function digestWithdraw(bytes32 appId, uint64 sigDeadline) public view returns (bytes32) {
        return keccak256(abi.encode(TAG_WITHDRAW, block.chainid, address(this), appId, sigDeadline));
    }

    function digestScoreCommit(uint64 jobId, uint8 memberIdx, address member, bytes32 commitHash, uint64 sigDeadline)
        public
        view
        returns (bytes32)
    {
        return keccak256(
            abi.encode(
                TAG_SCORE_COMMIT, block.chainid, address(this), jobId, memberIdx, member, commitHash, sigDeadline
            )
        );
    }

    function scoreCommitHashOf(uint64 jobId, uint8 memberIdx, bytes32 docHash, bytes32 salt)
        public
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(TAG_SCORE_DOC, jobId, memberIdx, docHash, salt));
    }

    function digestShortlist(
        uint64 jobId,
        uint16 activeCount,
        bytes32 appIdsHash,
        bytes32 scoresRoot,
        uint64 sigDeadline
    ) public view returns (bytes32) {
        return keccak256(
            abi.encode(
                TAG_SHORTLIST, block.chainid, address(this), jobId, activeCount, appIdsHash, scoresRoot, sigDeadline
            )
        );
    }

    function digestRelease(bytes32 appId, bytes32 kCommit, bytes32 envHash, uint64 sigDeadline)
        public
        view
        returns (bytes32)
    {
        return keccak256(abi.encode(TAG_RELEASE, block.chainid, address(this), appId, kCommit, envHash, sigDeadline));
    }

    function digestAck(bytes32 appId, bytes32 envHash, uint8 signerIdx, bool ok, uint64 sigDeadline)
        public
        view
        returns (bytes32)
    {
        return keccak256(abi.encode(TAG_ACK, block.chainid, address(this), appId, envHash, signerIdx, ok, sigDeadline));
    }

    function _scoresRoot(uint64 jobId) internal view returns (bytes32) {
        bytes32[] memory hashes = new bytes32[](jobs[jobId].n);
        for (uint256 i; i < hashes.length; i++) {
            hashes[i] = _scoresHash[jobId][i];
        }
        return keccak256(abi.encode(hashes));
    }
}
