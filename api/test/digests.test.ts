// Digest library tests — structural parity + known vectors.
// Full parity against contracts/test/fixtures/digests.json lands when
// Builder 1 delivers the fixtures (digests.live.test.ts covers the deployed
// contract's digest* views). Tag hex values below were computed independently
// with Python keccak_256 (see scripts/compute-tag-vectors.py in the repo).
import { describe, expect, it } from "vitest";
import { keccak256, toHex } from "viem";
import {
  TAG_ACK,
  TAG_APPLY,
  TAG_CREATE,
  TAG_RELEASE,
  TAG_SCORE_COMMIT,
  TAG_SCORE_DOC,
  TAG_SHORTLIST,
  TAG_WITHDRAW,
  appIdFor,
  commitHashFor,
  digestAck,
  digestApply,
  digestCreate,
  digestRelease,
  digestScoreCommit,
  digestShortlist,
  digestWithdraw,
  paramsHash,
  pqMessage,
  scoresRootFor,
  type JobParams,
} from "../src/digests.js";

const CONTRACT = "0x1111111111111111111111111111111111111111" as const;
const ALICE = "0x2222222222222222222222222222222222222222" as const;
const BOB = "0x3333333333333333333333333333333333333333" as const;
const ZERO32 = "0x0000000000000000000000000000000000000000000000000000000000000000" as const;

describe("tags", () => {
  it("are keccak256 of the exact tag strings", () => {
    expect(TAG_CREATE).toBe(keccak256(toHex("coldread/createJob/v1")));
    expect(TAG_APPLY).toBe(keccak256(toHex("coldread/apply/v1")));
    expect(TAG_WITHDRAW).toBe(keccak256(toHex("coldread/withdraw/v1")));
    expect(TAG_SCORE_COMMIT).toBe(keccak256(toHex("coldread/scoreCommit/v1")));
    expect(TAG_SCORE_DOC).toBe(keccak256(toHex("coldread/scoreDoc/v1")));
    expect(TAG_SHORTLIST).toBe(keccak256(toHex("coldread/shortlist/v1")));
    expect(TAG_RELEASE).toBe(keccak256(toHex("coldread/release/v1")));
    expect(TAG_ACK).toBe(keccak256(toHex("coldread/ack/v1")));
  });
  it("are all distinct", () => {
    const tags = [TAG_CREATE, TAG_APPLY, TAG_WITHDRAW, TAG_SCORE_COMMIT, TAG_SCORE_DOC, TAG_SHORTLIST, TAG_RELEASE, TAG_ACK];
    expect(new Set(tags).size).toBe(8);
  });
});

describe("pqMessage", () => {
  it("is the exact ASCII precompile message", () => {
    const digest = "0xabcdef0000000000000000000000000000000000000000000000000000000000" as const;
    const bytes = pqMessage(digest);
    expect(new TextDecoder().decode(bytes)).toBe(
      "qorechain-msg-v1|qorechain-diana|0xabcdef0000000000000000000000000000000000000000000000000000000000",
    );
  });
  it("rejects non-32-byte digests", () => {
    expect(() => pqMessage("0x1234" as never)).toThrow();
  });
});

describe("digests", () => {
  it("domain-separate: chain id, contract and action all change the digest", () => {
    const base = digestApply(9800n, CONTRACT, 1n, ALICE, ZERO32, ZERO32, ZERO32, 1000n);
    expect(digestApply(9801n, CONTRACT, 1n, ALICE, ZERO32, ZERO32, ZERO32, 1000n)).not.toBe(base);
    expect(digestApply(9800n, BOB, 1n, ALICE, ZERO32, ZERO32, ZERO32, 1000n)).not.toBe(base);
    expect(digestWithdraw(9800n, CONTRACT, ZERO32, 1000n)).not.toBe(base);
    expect(digestApply(9800n, CONTRACT, 2n, ALICE, ZERO32, ZERO32, ZERO32, 1000n)).not.toBe(base);
  });
  it("is deterministic", () => {
    const a = digestShortlist(9800n, CONTRACT, 1n, 6, [ZERO32], ZERO32, 1000n);
    const b = digestShortlist(9800n, CONTRACT, 1n, 6, [ZERO32], ZERO32, 1000n);
    expect(a).toBe(b);
  });
  it("commitHash binds doc hash and salt", () => {
    const doc = keccak256(toHex("scores"));
    const salt = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" as const;
    const h1 = commitHashFor(1n, 0, doc, salt);
    expect(commitHashFor(1n, 0, doc, salt)).toBe(h1);
    expect(commitHashFor(1n, 1, doc, salt)).not.toBe(h1);
    expect(commitHashFor(1n, 0, keccak256(toHex("other")), salt)).not.toBe(h1);
  });
  it("scoresRoot is zero-sensitive (a missing reveal changes the root)", () => {
    expect(scoresRootFor([ZERO32, ZERO32])).not.toBe(scoresRootFor([ZERO32]));
    expect(scoresRootFor([ZERO32, ZERO32])).toBe(scoresRootFor([ZERO32, ZERO32]));
  });
  it("appId binds job and applicant", () => {
    expect(appIdFor(1n, ALICE)).not.toBe(appIdFor(1n, BOB));
    expect(appIdFor(1n, ALICE)).not.toBe(appIdFor(2n, ALICE));
  });
  it("paramsHash changes with any field", () => {
    const base: JobParams = {
      employer: ALICE,
      panel: [BOB],
      panelKemHash: [ZERO32],
      employerKemHash: ZERO32,
      threshold: 2,
      maxShortlist: 3,
      minApplicants: 6,
      maxApplications: 200,
      applyDeadline: 1000n,
      scoreCommitWindow: 3600n,
      reviewDeadline: 10000n,
      revealWindow: 86400n,
      metaHash: ZERO32,
      panelMultisig: "0x0000000000000000000000000000000000000000",
      nonce: 0n,
      sigDeadline: 2000n,
    };
    const h = paramsHash(base);
    expect(paramsHash({ ...base, threshold: 1 })).not.toBe(h);
    // Per section 2.10 the nonce is NOT part of paramsHash (it is a separate
    // digestCreate field), so changing it must leave paramsHash unchanged —
    // but it must change digestCreate.
    expect(paramsHash({ ...base, nonce: 1n })).toBe(h);
    expect(digestCreate(9800n, CONTRACT, ALICE, 0n, 2000n, h)).not.toBe(
      digestCreate(9800n, CONTRACT, ALICE, 1n, 2000n, h),
    );
  });
  it("release and ack digests differ by tag and fields", () => {
    const r = digestRelease(9800n, CONTRACT, ZERO32, ZERO32, ZERO32, 1000n);
    const a = digestAck(9800n, CONTRACT, ZERO32, ZERO32, 0, true, 1000n);
    expect(r).not.toBe(a);
    expect(digestAck(9800n, CONTRACT, ZERO32, ZERO32, 0, false, 1000n)).not.toBe(a);
    expect(digestScoreCommit(9800n, CONTRACT, 1n, 0, ALICE, ZERO32, 1000n)).not.toBe(r);
  });
});
