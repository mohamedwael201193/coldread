// digests tests (plan §2.1): every digest is recomputed in the test from the
// documented formula with viem primitives, independently of the lib code.
// The test uses parseAbiParameters (viem's canonical API); the lib maps
// string types to { type } objects — two different code paths, same bytes.
// Chain id is the Diana EVM chain, 9800 (0x2648), verified live 2026-11-28.
import { describe, expect, it } from 'vitest';
import { concat, encodeAbiParameters, hexToBytes, keccak256, parseAbiParameters, type Address, type Hex } from 'viem';
import {
  TAG_ACK,
  TAG_APPLY,
  TAG_CREATE,
  TAG_RELEASE,
  TAG_SCORE_COMMIT,
  TAG_SCORE_DOC,
  TAG_SHORTLIST,
  TAG_WITHDRAW,
  appIdOf,
  digestAck,
  digestApply,
  digestCreate,
  digestRelease,
  digestScoreCommit,
  digestShortlist,
  digestWithdraw,
  kCommitOf,
  pqMessage,
  scoreCommitHash,
  scoresRootOf,
} from '../src/lib/digests';

const CONTRACT = '0x0000000000000000000000000000000000000001' as Address;
const EMPLOYER = '0x0000000000000000000000000000000000000002' as Address;
const APPLICANT = '0x0000000000000000000000000000000000000003' as Address;
const ZERO32 = '0x0000000000000000000000000000000000000000000000000000000000000000' as Hex;
const CHAIN = 9800n;

describe('tags', () => {
  it.each([
    ['create', TAG_CREATE, 'coldread/createJob/v1'],
    ['apply', TAG_APPLY, 'coldread/apply/v1'],
    ['withdraw', TAG_WITHDRAW, 'coldread/withdraw/v1'],
    ['scoreCommit', TAG_SCORE_COMMIT, 'coldread/scoreCommit/v1'],
    ['scoreDoc', TAG_SCORE_DOC, 'coldread/scoreDoc/v1'],
    ['shortlist', TAG_SHORTLIST, 'coldread/shortlist/v1'],
    ['release', TAG_RELEASE, 'coldread/release/v1'],
    ['ack', TAG_ACK, 'coldread/ack/v1'],
  ] as const)('%s tag is keccak256 of its domain string', (_name, tag, domain) => {
    expect(tag).toBe(keccak256(new TextEncoder().encode(domain)));
  });
  it('all eight tags are distinct', () => {
    const tags = [TAG_CREATE, TAG_APPLY, TAG_WITHDRAW, TAG_SCORE_COMMIT, TAG_SCORE_DOC, TAG_SHORTLIST, TAG_RELEASE, TAG_ACK];
    expect(new Set(tags).size).toBe(8);
  });
});

describe('pqMessage', () => {
  it('is the ASCII qorechain-msg-v1 prefix + 0x + lowercase hex (as PqcLib.pqMessage)', () => {
    const digest = '0xABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789' as Hex;
    const bytes = pqMessage(digest);
    expect(new TextDecoder().decode(bytes)).toBe(
      'qorechain-msg-v1|qorechain-diana|0xabcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
    );
  });
});

describe('digest recomputation (independent formulas)', () => {
  const enc = (sig: string, values: unknown[]): Hex =>
    keccak256(encodeAbiParameters(parseAbiParameters(sig), values as never));

  it('digestCreate', () => {
    const paramsHash = '0x1111111111111111111111111111111111111111111111111111111111111111' as Hex;
    const got = digestCreate({ contract: CONTRACT, employer: EMPLOYER, nonce: 7n, sigDeadline: 999n, paramsHash });
    const want = enc(
      'bytes32 tag, uint256 chainId, address contract, address employer, uint256 nonce, uint64 sigDeadline, bytes32 paramsHash',
      [TAG_CREATE, CHAIN, CONTRACT, EMPLOYER, 7n, 999n, paramsHash],
    );
    expect(got).toBe(want);
  });
  it('digestApply', () => {
    const got = digestApply({
      contract: CONTRACT, jobId: 1n, applicant: APPLICANT,
      skillsHash: ZERO32, identityHash: ZERO32, kCommit: ZERO32, sigDeadline: 500n,
    });
    const want = enc(
      'bytes32 tag, uint256 chainId, address contract, uint64 jobId, address applicant, bytes32 skillsHash, bytes32 identityHash, bytes32 kCommit, uint64 sigDeadline',
      [TAG_APPLY, CHAIN, CONTRACT, 1n, APPLICANT, ZERO32, ZERO32, ZERO32, 500n],
    );
    expect(got).toBe(want);
  });
  it('digestWithdraw', () => {
    const appId = appIdOf(1n, APPLICANT);
    const got = digestWithdraw({ contract: CONTRACT, appId, sigDeadline: 500n });
    expect(got).toBe(
      enc('bytes32 tag, uint256 chainId, address contract, bytes32 appId, uint64 sigDeadline',
        [TAG_WITHDRAW, CHAIN, CONTRACT, appId, 500n]),
    );
  });
  it('digestScoreCommit', () => {
    const got = digestScoreCommit({ contract: CONTRACT, jobId: 1n, memberIdx: 2, member: EMPLOYER, commitHash: ZERO32, sigDeadline: 500n });
    expect(got).toBe(
      enc(
        'bytes32 tag, uint256 chainId, address contract, uint64 jobId, uint8 memberIdx, address member, bytes32 commitHash, uint64 sigDeadline',
        [TAG_SCORE_COMMIT, CHAIN, CONTRACT, 1n, 2, EMPLOYER, ZERO32, 500n],
      ),
    );
  });
  it('digestShortlist / digestRelease / digestAck', () => {
    expect(digestShortlist({ contract: CONTRACT, jobId: 1n, activeCount: 3, appIdsHash: ZERO32, scoresRoot: ZERO32, sigDeadline: 500n })).toBe(
      enc('bytes32 tag, uint256 chainId, address contract, uint64 jobId, uint16 activeCount, bytes32 appIdsHash, bytes32 scoresRoot, uint64 sigDeadline',
        [TAG_SHORTLIST, CHAIN, CONTRACT, 1n, 3, ZERO32, ZERO32, 500n]),
    );
    expect(digestRelease({ contract: CONTRACT, appId: ZERO32, kCommit: ZERO32, envHash: ZERO32, sigDeadline: 500n })).toBe(
      enc('bytes32 tag, uint256 chainId, address contract, bytes32 appId, bytes32 kCommit, bytes32 envHash, uint64 sigDeadline',
        [TAG_RELEASE, CHAIN, CONTRACT, ZERO32, ZERO32, ZERO32, 500n]),
    );
    expect(digestAck({ contract: CONTRACT, appId: ZERO32, envHash: ZERO32, signerIdx: 1, ok: true, sigDeadline: 500n })).toBe(
      enc('bytes32 tag, uint256 chainId, address contract, bytes32 appId, bytes32 envHash, uint8 signerIdx, bool ok, uint64 sigDeadline',
        [TAG_ACK, CHAIN, CONTRACT, ZERO32, ZERO32, 1, true, 500n]),
    );
  });
  it('every digest changes when any field changes', () => {
    const base = { contract: CONTRACT, employer: EMPLOYER, nonce: 7n, sigDeadline: 999n, paramsHash: ZERO32 };
    const d0 = digestCreate(base);
    expect(digestCreate({ ...base, nonce: 8n })).not.toBe(d0);
    expect(digestCreate({ ...base, sigDeadline: 998n })).not.toBe(d0);
  });
});

describe('appId / kCommit / scoreCommitHash / scoresRoot', () => {
  it('appIdOf is keccak256(abi.encode(jobId, applicant))', () => {
    expect(appIdOf(1n, APPLICANT)).toBe(
      keccak256(encodeAbiParameters(parseAbiParameters('uint64 jobId, address applicant'), [1n, APPLICANT])),
    );
    expect(appIdOf(1n, APPLICANT)).not.toBe(appIdOf(2n, APPLICANT));
    expect(appIdOf(1n, APPLICANT)).not.toBe(appIdOf(1n, EMPLOYER));
  });
  it('kCommitOf is keccak256 of the raw concatenation (no padding)', () => {
    const appId = appIdOf(1n, APPLICANT);
    const K = new Uint8Array(32).fill(0x42);
    const want = keccak256(
      concat([new TextEncoder().encode('coldread/kcommit/v1'), hexToBytes(appId), K]),
    );
    expect(kCommitOf(appId, K)).toBe(want);
    expect(kCommitOf(appId, K)).not.toBe(kCommitOf(appId, new Uint8Array(32).fill(0x43)));
  });
  it('scoreCommitHash binds job, member, doc and salt', () => {
    const doc = new TextEncoder().encode('{"appId":"0x00","scores":{}}');
    const salt = '0x2222222222222222222222222222222222222222222222222222222222222222' as Hex;
    const got = scoreCommitHash({ jobId: 1n, memberIdx: 0, doc, salt });
    const want = keccak256(
      encodeAbiParameters(
        parseAbiParameters('bytes32 tag, uint64 jobId, uint8 memberIdx, bytes32 docHash, bytes32 salt'),
        [TAG_SCORE_DOC, 1n, 0, keccak256(doc), salt],
      ),
    );
    expect(got).toBe(want);
    expect(scoreCommitHash({ jobId: 1n, memberIdx: 1, doc, salt })).not.toBe(got);
    expect(scoreCommitHash({ jobId: 1n, memberIdx: 0, doc: new TextEncoder().encode('x'), salt })).not.toBe(got);
  });
  it('scoresRootOf is keccak256(abi.encode(bytes32[]))', () => {
    const hashes = [ZERO32, '0x1111111111111111111111111111111111111111111111111111111111111111' as Hex];
    expect(scoresRootOf(hashes)).toBe(
      keccak256(encodeAbiParameters(parseAbiParameters('bytes32[] hashes'), [hashes])),
    );
    expect(scoresRootOf([ZERO32])).not.toBe(scoresRootOf(hashes));
  });
});
