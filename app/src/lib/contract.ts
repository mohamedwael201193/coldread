// Coldread contract ABI — transcribed from contracts/src/Coldread.sol
// (read-only; the shipped contract is the source of truth, and
// deployments/diana.json pins the address). Function list matches plan §2
// and §5.3; digest helpers are public views on the contract and are also
// computed locally in digests.ts (parity-tested).
import { parseAbi, type Abi } from 'viem';

// NOTE: the contract's function is `submitApplication`, not `apply`
// (`apply` is a reserved keyword in solc 0.8.28 and does not compile).
// An earlier draft listed `apply` here; viem's type-level ABI parser also
// rejects that name, which is why the signatures are typed as string[] and
// parsed at runtime only. Runtime parsing was verified live (node probe,
// all signatures OK). The `jobs`/`apps` getters do not exist (those mappings
// are internal); use `getJob`/`getApp`.
const SIGNATURES: string[] = [
  'function precompiles() view returns (address verifyPrecompile, address keysPrecompile)',
  'function stateOf(uint64 jobId) view returns (uint8)',
  'function createJob((address employer, address[] panel, bytes32[] panelKemHash, bytes32 employerKemHash, uint8 threshold, uint8 maxShortlist, uint16 minApplicants, uint16 maxApplications, uint64 applyDeadline, uint64 scoreCommitWindow, uint64 reviewDeadline, uint64 revealWindow, bytes32 metaHash, address panelMultisig, uint256 nonce, uint64 sigDeadline) p, bytes meta, bytes employerSig) returns (uint64 jobId)',
  'function submitApplication(uint64 jobId, address applicant, bytes skillsEnvelope, bytes identityCt, bytes32 kCommit, uint64 sigDeadline, bytes sig) returns (bytes32 appId)',
  'function withdraw(bytes32 appId, uint64 sigDeadline, bytes sig)',
  'function commitScores(uint64 jobId, uint8 memberIdx, bytes32 commitHash, uint64 sigDeadline, bytes sig)',
  'function revealScores(uint64 jobId, uint8 memberIdx, bytes doc, bytes32 salt)',
  'function commitShortlist(uint64 jobId, bytes32[] appIds, uint8[] signerIdx, bytes[] sigs, uint64 sigDeadline)',
  'function release(bytes32 appId, bytes envelope, uint64 sigDeadline, bytes sig)',
  'function ackRelease(bytes32 appId, uint8 signerIdx, bool ok, uint64 sigDeadline, bytes sig)',
  'function markExpired(uint64 jobId)',
  'function neverRevealable(bytes32 appId) view returns (bool neverRevealable, uint8 reason)',
  'function orderingProof(bytes32 appId) view returns (uint64 appliedBlock, uint64 committedBlock, uint64 releasedBlock, bool ok)',
  'function getJob(uint64 jobId) view returns ((address employer, bytes32 employerPkHash, bytes32 employerKemHash, uint8 n, uint8 k, uint8 maxShortlist, uint16 minApplicants, uint16 maxApplications, uint64 applyDeadline, uint64 scoreCommitWindow, uint64 reviewDeadline, uint64 revealWindow, bytes32 metaHash, address panelMultisig, uint64 createdBlock, uint16 applicationCount, uint16 activeCount, uint8 shortlistCount, uint8 commitCount, uint8 revealCount, bool committed, uint64 committedBlock, uint64 committedAt, uint64 revealDeadline, bytes32 shortlistHash, bool expiredMarked))',
  'function getApp(bytes32 appId) view returns ((address applicant, uint64 jobId, bytes32 skillsHash, bytes32 identityHash, bytes32 kCommit, uint64 appliedBlock, uint64 appliedAt, uint8 status, bytes32 envHash, uint64 releasedBlock, uint64 releasedAt))',
  'function panelOf(uint64 jobId) view returns (address[] panel, bytes32[] pkHash, bytes32[] kemHash)',
  'function scoreStatus(uint64 jobId) view returns (bytes32[] commits, bytes32[] docs)',
  'function jobAppIds(uint64 jobId, uint256 offset, uint256 limit) view returns (bytes32[] out)',
  'function paramsHashOf((address employer, address[] panel, bytes32[] panelKemHash, bytes32 employerKemHash, uint8 threshold, uint8 maxShortlist, uint16 minApplicants, uint16 maxApplications, uint64 applyDeadline, uint64 scoreCommitWindow, uint64 reviewDeadline, uint64 revealWindow, bytes32 metaHash, address panelMultisig, uint256 nonce, uint64 sigDeadline) p) pure returns (bytes32)',
  'function digestCreate(address employer, uint256 nonce, uint64 sigDeadline, bytes32 paramsHash) view returns (bytes32)',
  'function digestApply(uint64 jobId, address applicant, bytes32 skillsHash, bytes32 identityHash, bytes32 kCommit, uint64 sigDeadline) view returns (bytes32)',
  'function digestWithdraw(bytes32 appId, uint64 sigDeadline) view returns (bytes32)',
  'function digestScoreCommit(uint64 jobId, uint8 memberIdx, address member, bytes32 commitHash, uint64 sigDeadline) view returns (bytes32)',
  'function scoreCommitHashOf(uint64 jobId, uint8 memberIdx, bytes32 docHash, bytes32 salt) pure returns (bytes32)',
  'function digestShortlist(uint64 jobId, uint16 activeCount, bytes32 appIdsHash, bytes32 scoresRoot, uint64 sigDeadline) view returns (bytes32)',
  'function digestRelease(bytes32 appId, bytes32 kCommit, bytes32 envHash, uint64 sigDeadline) view returns (bytes32)',
  'function digestAck(bytes32 appId, bytes32 envHash, uint8 signerIdx, bool ok, uint64 sigDeadline) view returns (bytes32)',
  'function acks(bytes32 appId, uint8 signerIdx) view returns (uint8)',
  'function employerNonce(address employer) view returns (uint256)',
  'function nextJobId() view returns (uint64)',
  'event JobCreated(uint64 indexed jobId, address indexed employer, address[] panel, uint8 threshold, uint8 maxShortlist, uint16 minApplicants, uint16 maxApplications, uint64 applyDeadline, uint64 scoreCommitWindow, uint64 reviewDeadline, uint64 revealWindow, bytes32 metaHash, bytes32[] panelKemHash, bytes32 employerKemHash, bytes32[] panelPkHash, bytes32 employerPkHash, address panelMultisig, uint64 atBlock, bytes meta)',
  'event ApplicationSubmitted(uint64 indexed jobId, bytes32 indexed appId, address indexed applicant, bytes32 skillsHash, bytes32 identityHash, bytes32 kCommit, uint64 atBlock, bytes skillsEnvelope, bytes identityCt)',
  'event ApplicationWithdrawn(uint64 indexed jobId, bytes32 indexed appId, uint64 atBlock)',
  'event ScoresCommitted(uint64 indexed jobId, uint8 indexed memberIdx, address member, bytes32 commitHash, uint64 atBlock)',
  'event ScoresRevealed(uint64 indexed jobId, uint8 indexed memberIdx, address member, bytes32 docHash, uint64 atBlock, bytes doc)',
  'event ShortlistCommitted(uint64 indexed jobId, bytes32 shortlistHash, bytes32[] appIds, bytes32 scoresRoot, uint8[] signerIdx, uint64 atBlock, uint64 revealDeadline)',
  'event KeyReleased(uint64 indexed jobId, bytes32 indexed appId, bytes32 envHash, uint64 atBlock, bytes envelope)',
  'event ReleaseAcked(bytes32 indexed appId, uint8 indexed signerIdx, bool ok, uint64 atBlock)',
  'event JobExpired(uint64 indexed jobId, uint64 atBlock)',
  'error PanelSize()',
  'error PanelDuplicate()',
  'error EmployerInPanel()',
  'error PanelKeyReuse()',
  'error KemHashInvalid()',
  'error BadThreshold()',
  'error BadShortlistCap()',
  'error BadMinApplicants()',
  'error BadMaxApplications()',
  'error BadDeadlines()',
  'error MetaTooLarge()',
  'error MetaHashMismatch()',
  'error KeyNotUsable(address who, uint8 code)',
  'error NonceUsed()',
  'error SigExpired()',
  'error BadSignature(address who)',
  'error UnknownJob()',
  'error NotOpen()',
  'error NotInReview()',
  'error AlreadyCommitted()',
  'error AlreadyApplied()',
  'error TooManyApplications()',
  'error ApplicantIsPanelOrEmployer()',
  'error BadSize(uint8 field)',
  'error UnknownApp()',
  'error NotApplied()',
  'error WithdrawLocked()',
  'error NotShortlisted()',
  'error BeforeCommit()',
  'error RevealWindowClosed()',
  'error NotEnoughApplicants()',
  'error ShortlistTooLarge()',
  'error ShortlistEmpty()',
  'error NotAscending()',
  'error NotJobApp()',
  'error NotEnoughScores()',
  'error NotEnoughSigners()',
  'error SignerNotAscending()',
  'error NotPanelMember()',
  'error ScoresNotRevealed(address member)',
  'error CommitWindowClosed()',
  'error AlreadyCommittedScores()',
  'error NoCommit()',
  'error RevealNotOpen()',
  'error ScoresAlreadyRevealed()',
  'error CommitMismatch()',
  'error AlreadyAcked()',
  'error BadAckSigner()',
  'error NotReleased()',
  'error NotExpired()',
  'error AlreadyMarked()',
];

export const COLDREAD_ABI: Abi = parseAbi(SIGNATURES);

export const APP_STATUS = ['None', 'Applied', 'Withdrawn', 'Shortlisted', 'Released'] as const;
export const JOB_STATE = ['None', 'Open', 'Review', 'Committed', 'RevealClosed', 'Expired'] as const;
/** neverRevealable reason codes (Coldread.sol): 0 none, 1 rejected, 2 withdrawn, 3 job expired, 4 shortlist lapsed. */
export const NEVER_REVEAL_REASONS = ['', 'Rejected — the job committed without this application', 'Withdrawn by the candidate', 'Job expired without a commit', 'Shortlisted but the reveal window lapsed'] as const;
