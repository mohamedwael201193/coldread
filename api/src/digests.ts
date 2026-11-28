// Coldread shared digest library — single source of truth for section 2.10.
// Pure viem functions. Copied (by scripts/sync-shared.mjs) to tools/lib/digests.mjs
// and, once the app exists, to app/src/lib/digests.ts. CI fails if copies differ.
// Parity: contracts/test/fixtures/digests.json (Builder 1) and the deployed
// contract's digest* views (digests.live.test.ts).
import {
  encodeAbiParameters,
  encodePacked,
  keccak256,
  stringToHex,
  type Address,
  type Hex,
} from "viem";

export const COSMOS_CHAIN_ID = "qorechain-diana";
export const EVM_CHAIN_ID = 9800;

export const TAG_CREATE = keccak256(stringToHex("coldread/createJob/v1"));
export const TAG_APPLY = keccak256(stringToHex("coldread/apply/v1"));
export const TAG_WITHDRAW = keccak256(stringToHex("coldread/withdraw/v1"));
export const TAG_SCORE_COMMIT = keccak256(stringToHex("coldread/scoreCommit/v1"));
export const TAG_SCORE_DOC = keccak256(stringToHex("coldread/scoreDoc/v1"));
export const TAG_SHORTLIST = keccak256(stringToHex("coldread/shortlist/v1"));
export const TAG_RELEASE = keccak256(stringToHex("coldread/release/v1"));
export const TAG_ACK = keccak256(stringToHex("coldread/ack/v1"));

export const TAGS = {
  create: TAG_CREATE,
  apply: TAG_APPLY,
  withdraw: TAG_WITHDRAW,
  scoreCommit: TAG_SCORE_COMMIT,
  scoreDoc: TAG_SCORE_DOC,
  shortlist: TAG_SHORTLIST,
  release: TAG_RELEASE,
  ack: TAG_ACK,
} as const;

/** Bytes passed to pqcVerify: ASCII `qorechain-msg-v1|qorechain-diana|0x<64 hex>`. */
export function pqMessage(digest: Hex): Uint8Array {
  const hex = digest.toLowerCase().startsWith("0x") ? digest.toLowerCase().slice(2) : digest;
  if (hex.length !== 64) throw new Error("pqMessage: digest must be 32 bytes");
  return new TextEncoder().encode(`qorechain-msg-v1|${COSMOS_CHAIN_ID}|0x${hex}`);
}

export function pqMessageHex(digest: Hex): Hex {
  return `0x${Buffer.from(pqMessage(digest)).toString("hex")}` as Hex;
}

export interface JobParams {
  employer: Address;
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
  nonce: bigint;
  sigDeadline: bigint;
}

export function paramsHash(p: JobParams): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "address[]" },
        { type: "bytes32[]" },
        { type: "bytes32" },
        { type: "uint8" },
        { type: "uint8" },
        { type: "uint16" },
        { type: "uint16" },
        { type: "uint64" },
        { type: "uint64" },
        { type: "uint64" },
        { type: "uint64" },
        { type: "bytes32" },
        { type: "address" },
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
    ),
  );
}

/** keccak256(abi.encode(TAG_SCORE_DOC, jobId, memberIdx, keccak256(doc), salt)) */
export function commitHashFor(
  jobId: bigint,
  memberIdx: number,
  docHash: Hex,
  salt: Hex,
): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "bytes32" },
        { type: "uint64" },
        { type: "uint8" },
        { type: "bytes32" },
        { type: "bytes32" },
      ],
      [TAG_SCORE_DOC, jobId, memberIdx, docHash, salt],
    ),
  );
}

/** keccak256(abi.encode(scoresHash[0..n-1])) — zero for a member who did not reveal. */
export function scoresRootFor(scoresHash: Hex[]): Hex {
  return keccak256(encodeAbiParameters([{ type: "bytes32[]" }], [scoresHash]));
}

/** keccak256(abi.encodePacked(appIds)) — the only packed digest in the protocol. */
export function appIdsHash(appIds: Hex[]): Hex {
  return keccak256(encodePacked(["bytes32[]"], [appIds]));
}

/** appId = keccak256(abi.encode(jobId, applicant)) */
export function appIdFor(jobId: bigint, applicant: Address): Hex {
  return keccak256(
    encodeAbiParameters([{ type: "uint64" }, { type: "address" }], [jobId, applicant]),
  );
}

export function digestCreate(
  chainId: bigint,
  contract: Address,
  employer: Address,
  nonce: bigint,
  sigDeadline: bigint,
  pHash: Hex,
): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "bytes32" },
        { type: "uint256" },
        { type: "address" },
        { type: "address" },
        { type: "uint256" },
        { type: "uint64" },
        { type: "bytes32" },
      ],
      [TAG_CREATE, chainId, contract, employer, nonce, sigDeadline, pHash],
    ),
  );
}

export function digestApply(
  chainId: bigint,
  contract: Address,
  jobId: bigint,
  applicant: Address,
  skillsHash: Hex,
  identityHash: Hex,
  kCommit: Hex,
  sigDeadline: bigint,
): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "bytes32" },
        { type: "uint256" },
        { type: "address" },
        { type: "uint64" },
        { type: "address" },
        { type: "bytes32" },
        { type: "bytes32" },
        { type: "bytes32" },
        { type: "uint64" },
      ],
      [TAG_APPLY, chainId, contract, jobId, applicant, skillsHash, identityHash, kCommit, sigDeadline],
    ),
  );
}

export function digestWithdraw(
  chainId: bigint,
  contract: Address,
  appId: Hex,
  sigDeadline: bigint,
): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "bytes32" },
        { type: "uint256" },
        { type: "address" },
        { type: "bytes32" },
        { type: "uint64" },
      ],
      [TAG_WITHDRAW, chainId, contract, appId, sigDeadline],
    ),
  );
}

export function digestScoreCommit(
  chainId: bigint,
  contract: Address,
  jobId: bigint,
  memberIdx: number,
  member: Address,
  commitHash: Hex,
  sigDeadline: bigint,
): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "bytes32" },
        { type: "uint256" },
        { type: "address" },
        { type: "uint64" },
        { type: "uint8" },
        { type: "address" },
        { type: "bytes32" },
        { type: "uint64" },
      ],
      [TAG_SCORE_COMMIT, chainId, contract, jobId, memberIdx, member, commitHash, sigDeadline],
    ),
  );
}

export function digestShortlist(
  chainId: bigint,
  contract: Address,
  jobId: bigint,
  activeCount: number,
  appIds: Hex[],
  scoresRoot: Hex,
  sigDeadline: bigint,
): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "bytes32" },
        { type: "uint256" },
        { type: "address" },
        { type: "uint64" },
        { type: "uint16" },
        { type: "bytes32" },
        { type: "bytes32" },
        { type: "uint64" },
      ],
      [TAG_SHORTLIST, chainId, contract, jobId, activeCount, appIdsHash(appIds), scoresRoot, sigDeadline],
    ),
  );
}

export function digestRelease(
  chainId: bigint,
  contract: Address,
  appId: Hex,
  kCommit: Hex,
  envHash: Hex,
  sigDeadline: bigint,
): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "bytes32" },
        { type: "uint256" },
        { type: "address" },
        { type: "bytes32" },
        { type: "bytes32" },
        { type: "bytes32" },
        { type: "uint64" },
      ],
      [TAG_RELEASE, chainId, contract, appId, kCommit, envHash, sigDeadline],
    ),
  );
}

export function digestAck(
  chainId: bigint,
  contract: Address,
  appId: Hex,
  envHash: Hex,
  signerIdx: number,
  ok: boolean,
  sigDeadline: bigint,
): Hex {
  return keccak256(
    encodeAbiParameters(
      [
        { type: "bytes32" },
        { type: "uint256" },
        { type: "address" },
        { type: "bytes32" },
        { type: "bytes32" },
        { type: "uint8" },
        { type: "bool" },
        { type: "uint64" },
      ],
      [TAG_ACK, chainId, contract, appId, envHash, signerIdx, ok, sigDeadline],
    ),
  );
}
