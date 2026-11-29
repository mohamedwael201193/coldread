// Domain-separated digests (plan §2.10). Every digest the contract verifies
// is built here with viem's abi.encode, so the browser signs exactly the
// bytes Coldread.sol hashes. Parity with the contract's public
// digest* view functions is covered by test/digests.test.ts (vectors) and,
// once deployed, by a live read of those views.
import { concat, encodeAbiParameters, hexToBytes, keccak256, type Address, type Hex } from 'viem';
import { CHAIN_ID, COLDREAD_ADDRESS } from './config';

export const TAG_CREATE = keccak256(new TextEncoder().encode('coldread/createJob/v1'));
export const TAG_APPLY = keccak256(new TextEncoder().encode('coldread/apply/v1'));
export const TAG_WITHDRAW = keccak256(new TextEncoder().encode('coldread/withdraw/v1'));
export const TAG_SCORE_COMMIT = keccak256(new TextEncoder().encode('coldread/scoreCommit/v1'));
export const TAG_SCORE_DOC = keccak256(new TextEncoder().encode('coldread/scoreDoc/v1'));
export const TAG_SHORTLIST = keccak256(new TextEncoder().encode('coldread/shortlist/v1'));
export const TAG_RELEASE = keccak256(new TextEncoder().encode('coldread/release/v1'));
export const TAG_ACK = keccak256(new TextEncoder().encode('coldread/ack/v1'));

export const CONTRACT_ADDRESS = COLDREAD_ADDRESS;

/** Bytes passed to pqcVerify: ASCII `qorechain-msg-v1|qorechain-diana|0x` + 64 lowercase hex chars. */
export function pqMessage(digest: Hex): Uint8Array {
  return new TextEncoder().encode(`qorechain-msg-v1|qorechain-diana|${digest.slice(2).toLowerCase()}`);
}
export const pqMessageHex = (digest: Hex): Hex =>
  `0x${Array.from(pqMessage(digest), (b) => b.toString(16).padStart(2, '0')).join('')}` as Hex;

const enc = (
  types: readonly unknown[],
  values: readonly unknown[],
): Hex =>
  keccak256(
    encodeAbiParameters(
      // viem 2.58 takes ABI parameter OBJECTS, not bare type strings:
      // a string has no `.type`, so compile() throws reading `.match`.
      (types as readonly string[]).map((t) => ({ type: t })) as never,
      values as never,
    ),
  );

/** keccak256(abi.encode(panel, panelKemHash, employerKemHash, threshold, maxShortlist, minApplicants, maxApplications, applyDeadline, scoreCommitWindow, reviewDeadline, revealWindow, metaHash, panelMultisig)) */
export function paramsHash(p: {
  panel: Address[];
  panelKemHash: Hex[];
  employerKemHash: Hex;
  threshold: number;
  maxShortlist: number;
  minApplicants: number;
  maxApplications: number;
  applyDeadline: bigint;
  scoreCommitWindow: bigint;
  reviewDeadline: bigint;
  revealWindow: bigint;
  metaHash: Hex;
  panelMultisig: Address;
}): Hex {
  return enc(
    [
      'address[]',
      'bytes32[]',
      'bytes32',
      'uint8',
      'uint8',
      'uint16',
      'uint16',
      'uint64',
      'uint64',
      'uint64',
      'uint64',
      'bytes32',
      'address',
    ],
    [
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
      p.panelMultisig,
    ],
  );
}

export const digestCreate = (o: {
  contract: Address;
  employer: Address;
  nonce: bigint;
  sigDeadline: bigint;
  paramsHash: Hex;
}): Hex =>
  enc(
    ['bytes32', 'uint256', 'address', 'address', 'uint256', 'uint64', 'bytes32'],
    [TAG_CREATE, BigInt(CHAIN_ID), o.contract, o.employer, o.nonce, o.sigDeadline, o.paramsHash],
  );

export const digestApply = (o: {
  contract: Address;
  jobId: bigint;
  applicant: Address;
  skillsHash: Hex;
  identityHash: Hex;
  kCommit: Hex;
  sigDeadline: bigint;
}): Hex =>
  enc(
    ['bytes32', 'uint256', 'address', 'uint64', 'address', 'bytes32', 'bytes32', 'bytes32', 'uint64'],
    [
      TAG_APPLY,
      BigInt(CHAIN_ID),
      o.contract,
      o.jobId,
      o.applicant,
      o.skillsHash,
      o.identityHash,
      o.kCommit,
      o.sigDeadline,
    ],
  );

export const digestWithdraw = (o: { contract: Address; appId: Hex; sigDeadline: bigint }): Hex =>
  enc(
    ['bytes32', 'uint256', 'address', 'bytes32', 'uint64'],
    [TAG_WITHDRAW, BigInt(CHAIN_ID), o.contract, o.appId, o.sigDeadline],
  );

export const digestScoreCommit = (o: {
  contract: Address;
  jobId: bigint;
  memberIdx: number;
  member: Address;
  commitHash: Hex;
  sigDeadline: bigint;
}): Hex =>
  enc(
    ['bytes32', 'uint256', 'address', 'uint64', 'uint8', 'address', 'bytes32', 'uint64'],
    [
      TAG_SCORE_COMMIT,
      BigInt(CHAIN_ID),
      o.contract,
      o.jobId,
      o.memberIdx,
      o.member,
      o.commitHash,
      o.sigDeadline,
    ],
  );

/** keccak256(abi.encode(TAG_SCORE_DOC, jobId, memberIdx, keccak256(doc), salt)) */
export const scoreCommitHash = (o: { jobId: bigint; memberIdx: number; doc: Uint8Array; salt: Hex }): Hex =>
  enc(
    ['bytes32', 'uint64', 'uint8', 'bytes32', 'bytes32'],
    [TAG_SCORE_DOC, o.jobId, o.memberIdx, keccak256(o.doc), o.salt],
  );

export const digestShortlist = (o: {
  contract: Address;
  jobId: bigint;
  activeCount: number;
  appIdsHash: Hex;
  scoresRoot: Hex;
  sigDeadline: bigint;
}): Hex =>
  enc(
    ['bytes32', 'uint256', 'address', 'uint64', 'uint16', 'bytes32', 'bytes32', 'uint64'],
    [
      TAG_SHORTLIST,
      BigInt(CHAIN_ID),
      o.contract,
      o.jobId,
      o.activeCount,
      o.appIdsHash,
      o.scoresRoot,
      o.sigDeadline,
    ],
  );

export const digestRelease = (o: {
  contract: Address;
  appId: Hex;
  kCommit: Hex;
  envHash: Hex;
  sigDeadline: bigint;
}): Hex =>
  enc(
    ['bytes32', 'uint256', 'address', 'bytes32', 'bytes32', 'bytes32', 'uint64'],
    [TAG_RELEASE, BigInt(CHAIN_ID), o.contract, o.appId, o.kCommit, o.envHash, o.sigDeadline],
  );

export const digestAck = (o: {
  contract: Address;
  appId: Hex;
  envHash: Hex;
  signerIdx: number;
  ok: boolean;
  sigDeadline: bigint;
}): Hex =>
  enc(
    ['bytes32', 'uint256', 'address', 'bytes32', 'bytes32', 'uint8', 'bool', 'uint64'],
    [TAG_ACK, BigInt(CHAIN_ID), o.contract, o.appId, o.envHash, o.signerIdx, o.ok, o.sigDeadline],
  );

/** keccak256(abi.encode(jobId, applicant)) — the application id. */
export const appIdOf = (jobId: bigint, applicant: Address): Hex =>
  keccak256(
    encodeAbiParameters([{ type: 'uint64' }, { type: 'address' }] as never, [jobId, applicant] as never),
  );

/** keccak256(abi.encodePacked("coldread/kcommit/v1", appId, K)) — raw concatenation, no padding.
 * NOTE: viem's concat() does NOT hex-decode 0x-strings (it UTF-8-encodes them),
 * so appId must be converted with hexToBytes first — the first version of
 * this function passed the hex strings and produced a 151-byte input that
 * could never match the contract. Caught by test/digests.test.ts. */
export const kCommitOf = (appId: Hex, K: Uint8Array): Hex =>
  keccak256(concat([new TextEncoder().encode('coldread/kcommit/v1'), hexToBytes(appId), K]));

/** keccak256(abi.encode(scoresHash[0..n-1])) — zero for a member who did not reveal. */
export const scoresRootOf = (hashes: Hex[]): Hex =>
  keccak256(encodeAbiParameters([{ type: 'bytes32[]' }] as never, [hashes] as never));
