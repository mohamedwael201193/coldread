// Generates real ML-DSA-87 fixtures for the Foundry suites.
// Deterministic: every keypair comes from a fixed seed, every digest is
// computed with viem (independent implementation of the contract's
// abi.encode digests). The contract's digest* views are checked against
// these values in DigestVectors.t.sol, so a Node-side encoding mistake is
// caught there instead of silently passing.
// Output: test/fixtures/fixtures.json (public keys + signatures only;
// secret keys never leave process memory) and test/fixtures/digests.json.
// Usage: node script/gen-fixtures.mjs
import { createHash } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import { keccak256, encodeAbiParameters, encodePacked, toHex } from "viem";
import { mldsa } from "@qorechain/pqc";
import { pqVerify, messagePqSignBytes } from "@qorechain/qoresign";

const CHAIN_ID = 9800n;
const CONTRACT = "0x000000000000000000000000000000000000c01d";
const T0 = 1800000000;
const COSMOS = "qorechain-diana";

const tag = (s) => keccak256(toHex(new TextEncoder().encode(s)));
const TAG_CREATE = tag("coldread/createJob/v1");
const TAG_APPLY = tag("coldread/apply/v1");
const TAG_WITHDRAW = tag("coldread/withdraw/v1");
const TAG_SCORE_COMMIT = tag("coldread/scoreCommit/v1");
const TAG_SCORE_DOC = tag("coldread/scoreDoc/v1");
const TAG_SHORTLIST = tag("coldread/shortlist/v1");
const TAG_RELEASE = tag("coldread/release/v1");
const TAG_ACK = tag("coldread/ack/v1");

const hx = (b) => toHex(b);
const enc = (types, values) => encodeAbiParameters(types, values);
const digest = (types, values) => keccak256(enc(types, values));
const pqMsg = (d) => `qorechain-msg-v1|${COSMOS}|0x${d.slice(2)}`;

function keypair(name) {
  const seed = createHash("sha256").update(`coldread-fixture/${name}`).digest();
  const kp = mldsa.keygen(seed);
  return { name, publicKey: kp.publicKey, secretKey: kp.secretKey };
}

function sign(kp, d) {
  const msg = new TextEncoder().encode(pqMsg(d));
  // Cross-check the message layout against qoresign's helper.
  const viaLib = Buffer.from(messagePqSignBytes(COSMOS, `0x${d.slice(2)}`)).toString();
  if (viaLib !== pqMsg(d)) throw new Error(`pqMessage mismatch for ${d}`);
  const sig = mldsa.sign(kp.secretKey, msg);
  if (!mldsa.verify(kp.publicKey, msg, sig)) throw new Error("pqc self-verify failed");
  if (!pqVerify(kp.publicKey, msg, sig)) throw new Error("qoresign verify failed");
  return hx(sig);
}

const A = (n) => `0x${n.toString(16).padStart(40, "0")}`;
// Fixed actor addresses (test-only, no funds).
const employer = { addr: A(0xe001), kp: keypair("employer") };
const panel = [1, 2, 3, 4, 5].map((i) => ({ addr: A(0x9000 + i), kp: keypair(`panel-${i}`) }));
const applicants = Array.from({ length: 12 }, (_, i) => ({
  addr: A(0xa000 + i + 1),
  kp: keypair(`applicant-${i + 1}`),
}));
const outsider = { addr: A(0x0ff1), kp: keypair("outsider") };
const rotated = { kp: keypair("panel-1-rotated") }; // second key for panel-1 (key-mismatch tests)

const kemHash = (name) => keccak256(toHex(new TextEncoder().encode(`coldread-kem/${name}`)));

function bytesPattern(len, fill, marker) {
  const b = Buffer.alloc(len, fill);
  b.write(marker, 0, "utf8");
  return b;
}

function makeJob(id, n, k, maxShortlist, metaStr, maxApplications = 200, minApplicants = 6, nonce = 0) {
  const members = panel.slice(0, n);
  const meta = new TextEncoder().encode(metaStr);
  const metaHash = keccak256(meta);
  const params = {
    employer: employer.addr,
    panel: members.map((m) => m.addr),
    panelKemHash: members.map((m) => kemHash(`panel-${panel.indexOf(m) + 1}`)),
    employerKemHash: kemHash("employer"),
    threshold: k,
    maxShortlist,
    minApplicants,
    maxApplications,
    applyDeadline: T0 + 3600,
    scoreCommitWindow: 3600,
    reviewDeadline: T0 + 10800,
    revealWindow: 3600,
    metaHash,
    panelMultisig: "0x0000000000000000000000000000000000000000",
    nonce,
    sigDeadline: T0 + 600,
  };
  const paramsHash = digest(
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
      params.panel,
      params.panelKemHash,
      params.employerKemHash,
      params.threshold,
      params.maxShortlist,
      params.minApplicants,
      params.maxApplications,
      BigInt(params.applyDeadline),
      BigInt(params.scoreCommitWindow),
      BigInt(params.reviewDeadline),
      BigInt(params.revealWindow),
      params.metaHash,
      params.panelMultisig,
    ],
  );
  const createDigest = digest(
    [
      { type: "bytes32" },
      { type: "uint256" },
      { type: "address" },
      { type: "address" },
      { type: "uint256" },
      { type: "uint64" },
      { type: "bytes32" },
    ],
    [TAG_CREATE, CHAIN_ID, CONTRACT, employer.addr, BigInt(params.nonce), BigInt(params.sigDeadline), paramsHash],
  );
  return {
    id,
    ...params,
    meta: metaStr,
    metaHash,
    paramsHash,
    createDigest,
    createSig: sign(employer.kp, createDigest),
  };
}

const jobs = [
  makeJob(1, 3, 2, 3, '{"v":1,"label":"LAB","title":"Coldread lab job 1"}'),
  // Job 2 uses nonce 1 so a test can create job 1 then job 2 in sequence
  // (the employer nonce is sequential: 0, then 1).
  makeJob(2, 5, 3, 5, '{"v":1,"label":"LAB","title":"Coldread lab job 2"}', 200, 6, 1),
  makeJob(3, 3, 2, 3, '{"v":1,"label":"LAB","title":"Coldread lab job 3"}', 6, 6, 2),
];

// Per-applicant material.
function makeApply(job, appIdx) {
  const app = applicants[appIdx - 1];
  const n = job.panel.length;
  const skillsLen = n === 3 ? 6000 : 9000;
  const skillsEnvelope = bytesPattern(skillsLen, appIdx, `skills-${job.id}-${appIdx}`);
  const identityCt = bytesPattern(200, appIdx + 40, `id-${job.id}-${appIdx}`);
  const skillsHash = keccak256(skillsEnvelope);
  const identityHash = keccak256(identityCt);
  const kCommit = keccak256(toHex(new TextEncoder().encode(`coldread/kcommit/v1/${job.id}/${appIdx}`)));
  const appId = digest(
    [{ type: "uint64" }, { type: "address" }],
    [BigInt(job.id), app.addr],
  );
  const sigDeadline = job.applyDeadline;
  const applyDigest = digest(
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
    [TAG_APPLY, CHAIN_ID, CONTRACT, BigInt(job.id), app.addr, skillsHash, identityHash, kCommit, BigInt(sigDeadline)],
  );
  const withdrawDigest = digest(
    [{ type: "bytes32" }, { type: "uint256" }, { type: "address" }, { type: "bytes32" }, { type: "uint64" }],
    [TAG_WITHDRAW, CHAIN_ID, CONTRACT, appId, BigInt(job.reviewDeadline)],
  );
  // Release envelope: n+1 recipients.
  const envLen = n === 3 ? 7000 : 10500;
  const envelope = bytesPattern(envLen, appIdx + 80, `release-${job.id}-${appIdx}`);
  const envHash = keccak256(envelope);
  const releaseDigest = digest(
    [
      { type: "bytes32" },
      { type: "uint256" },
      { type: "address" },
      { type: "bytes32" },
      { type: "bytes32" },
      { type: "bytes32" },
      { type: "uint64" },
    ],
    [TAG_RELEASE, CHAIN_ID, CONTRACT, appId, kCommit, envHash, BigInt(T0 + 20000)],
  );
  return {
    jobId: job.id,
    appIdx,
    applicant: app.addr,
    appId,
    skillsEnvelope: hx(skillsEnvelope),
    identityCt: hx(identityCt),
    skillsHash,
    identityHash,
    kCommit,
    applyDigest,
    applySig: sign(app.kp, applyDigest),
    withdrawDigest,
    withdrawSig: sign(app.kp, withdrawDigest),
    envelope: hx(envelope),
    envHash,
    releaseDigest,
    releaseSig: sign(app.kp, releaseDigest),
  };
}

// Nested arrays [jobIdx][appIdx-1]: Foundry parseJson cannot select keys
// containing ":" or bare numeric keys, so everything is array-indexed.
const applies = [[], [], []];
for (const job of jobs) {
  const count = job.id === 1 ? 12 : job.id === 2 ? 6 : 7;
  for (let i = 1; i <= count; i++) {
    applies[job.id - 1][i - 1] = makeApply(job, i);
  }
}

// Score commits / reveals per member.
function makeScore(job, memberIdx) {
  const member = panel[memberIdx];
  const doc = new TextEncoder().encode(
    JSON.stringify({ v: 1, jobId: job.id, member: memberIdx, scores: { c1: 8 - memberIdx, c2: 7 } }),
  );
  const docHash = keccak256(doc);
  const salt = keccak256(toHex(new TextEncoder().encode(`coldread-salt/${job.id}/${memberIdx}`)));
  const commitHash = digest(
    [
      { type: "bytes32" },
      { type: "uint64" },
      { type: "uint8" },
      { type: "bytes32" },
      { type: "bytes32" },
    ],
    [TAG_SCORE_DOC, BigInt(job.id), memberIdx, docHash, salt],
  );
  const sigDeadline = job.applyDeadline + job.scoreCommitWindow;
  const commitDigest = digest(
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
    [TAG_SCORE_COMMIT, CHAIN_ID, CONTRACT, BigInt(job.id), memberIdx, member.addr, commitHash, BigInt(sigDeadline)],
  );
  return {
    jobId: job.id,
    memberIdx,
    member: member.addr,
    doc: hx(doc),
    docHash,
    salt,
    commitHash,
    commitDigest,
    commitSig: sign(member.kp, commitDigest),
  };
}

const scores = [[], [], []];
for (const job of jobs) {
  for (let m = 0; m < job.panel.length; m++) {
    scores[job.id - 1][m] = makeScore(job, m);
  }
}

function scoresRoot(job, revealedIdxs) {
  const hashes = job.panel.map((_, i) =>
    revealedIdxs.includes(i) ? scores[job.id - 1][i].docHash : "0x" + "00".repeat(32),
  );
  return digest([{ type: "bytes32[]" }], [hashes]);
}

// Shortlist variants.
function makeShortlist(job, appIdxs, signerIdxs, activeCount, revealedIdxs) {
  const appIds = appIdxs
    .map((i) => applies[job.id - 1][i - 1].appId)
    .sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
  const appIdsHash = keccak256(encodePacked(["bytes32[]"], [appIds]));
  const root = scoresRoot(job, revealedIdxs);
  const sigDeadline = job.reviewDeadline;
  const shortDigest = digest(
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
    [TAG_SHORTLIST, CHAIN_ID, CONTRACT, BigInt(job.id), activeCount, appIdsHash, root, BigInt(sigDeadline)],
  );
  // Positional array ("" for non-signers): numeric object keys are not
  // selectable by Foundry parseJson.
  const sigs = new Array(job.panel.length).fill("");
  for (const s of signerIdxs) {
    sigs[s] = sign(panel[s].kp, shortDigest);
  }
  return { jobId: job.id, appIdxs, appIds, signerIdxs, activeCount, scoresRoot: root, shortDigest, sigs };
}

const shortlists = {
  j1_full: makeShortlist(jobs[0], [2, 5, 9], [0, 1], 12, [0, 1, 2]),
  j1_full_02: makeShortlist(jobs[0], [2, 5, 9], [0, 2], 12, [0, 1, 2]),
  j1_full_12: makeShortlist(jobs[0], [2, 5, 9], [1, 2], 12, [0, 1, 2]),
  j1_six: makeShortlist(jobs[0], [1, 2, 3], [0, 1], 6, [0, 1, 2]),
  j1_two_reveal: makeShortlist(jobs[0], [2, 5, 9], [0, 1], 12, [0, 1]),
  j2_full: makeShortlist(jobs[1], [1, 2, 3], [0, 1, 2], 6, [0, 1, 2, 3, 4]),
};

// Acks per release.
function makeAck(job, appIdx, signerIdx, ok) {
  const app = applies[job.id - 1][appIdx - 1];
  const signer = signerIdx === job.panel.length ? employer : panel[signerIdx];
  const sigDeadline = T0 + 30000;
  const ackDigest = digest(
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
    [TAG_ACK, CHAIN_ID, CONTRACT, app.appId, app.envHash, signerIdx, ok, BigInt(sigDeadline)],
  );
  return {
    jobId: job.id,
    appIdx,
    signerIdx,
    signer: signer.addr,
    ok,
    ackDigest,
    ackSig: sign(signer.kp, ackDigest),
  };
}

const acks = {};
for (const [jobId, appIdxs] of [[1, [2, 5, 9]], [2, [1, 2, 3]]]) {
  const job = jobs[jobId - 1];
  for (const a of appIdxs) {
    for (let s = 0; s <= job.panel.length; s++) {
      for (const ok of [true, false]) {
        acks[`j${jobId}_a${a}_s${s}_${ok}`] = makeAck(job, a, s, ok);
      }
    }
  }
}

// Outsider forgeries: outsider signs genuine digests (wrong key -> BadSignature).
const forgeries = {
  applyOutsider: {
    digest: applies[0][0].applyDigest,
    sig: sign(outsider.kp, applies[0][0].applyDigest),
  },
  shortlistOutsider: {
    digest: shortlists.j1_full.shortDigest,
    sig: sign(outsider.kp, shortlists.j1_full.shortDigest),
  },
  scoreCommitOutsider: {
    digest: scores[0][0].commitDigest,
    sig: sign(outsider.kp, scores[0][0].commitDigest),
  },
  // Panel member 1 signs with a rotated (unpinned) key over the real digest.
  shortlistRotated: {
    digest: shortlists.j1_full.shortDigest,
    sig: sign(rotated.kp, shortlists.j1_full.shortDigest),
  },
  // Employer signature over a different job's digest (cross-job replay material).
  createJob2SigOnJob1: {
    digest: jobs[0].createDigest,
    sig: sign(employer.kp, jobs[1].createDigest),
  },
};

const actors = {
  employer: { address: employer.addr, pk: hx(employer.kp.publicKey), kemHash: kemHash("employer") },
  panel: panel.map((m, i) => ({
    address: m.addr,
    pk: hx(m.kp.publicKey),
    kemHash: kemHash(`panel-${i + 1}`),
  })),
  applicants: applicants.map((a) => ({ address: a.addr, pk: hx(a.kp.publicKey) })),
  outsider: { address: outsider.addr, pk: hx(outsider.kp.publicKey) },
  rotatedPanel1Pk: hx(rotated.kp.publicKey),
};

mkdirSync("test/fixtures", { recursive: true });
// Per-item files: Foundry's EVM memory never shrinks inside one test, so
// re-reading a 1.46 MB applies.json per accessor blew the gas limit
// (MemoryOOG at ~1.07G gas). Each file below is one item (<= ~60 KB), so a
// test's total memory stays small. Path convention for the Solidity harness:
// "<dir>/<item>.<field>" — the first segment is the file, the rest is the
// JSON path inside it (e.g. "applies/j1_a1.applySig").
for (const d of ["actors", "jobs", "applies", "scores", "shortlists", "acks"]) {
  mkdirSync(`test/fixtures/${d}`, { recursive: true });
}
const writeItem = (dir, name, obj) =>
  writeFileSync(`test/fixtures/${dir}/${name}.json`, JSON.stringify(obj, null, 2));
writeItem("actors", "employer", actors.employer);
actors.panel.forEach((m, i) => writeItem("actors", `panel${i}`, m));
actors.applicants.forEach((a, i) => writeItem("actors", `applicant${i + 1}`, a));
writeItem("actors", "outsider", actors.outsider);
writeItem("actors", "rotated", { pk: actors.rotatedPanel1Pk });
for (const job of jobs) writeItem("jobs", `job${job.id}`, job);
for (const jobApplies of applies) {
  for (const a of jobApplies) writeItem("applies", `j${a.jobId}_a${a.appIdx}`, a);
}
for (const jobScores of scores) {
  for (const s of jobScores) writeItem("scores", `j${s.jobId}_m${s.memberIdx}`, s);
}
for (const [key, s] of Object.entries(shortlists)) writeItem("shortlists", key, s);
for (const [key, a] of Object.entries(acks)) writeItem("acks", key, a);
writeFileSync("test/fixtures/forgeries.json", JSON.stringify(forgeries, null, 2));
const digests = {
  chainId: 9800,
  contract: CONTRACT,
  t0: T0,
  createJob1: jobs[0].createDigest,
  createJob2: jobs[1].createDigest,
  paramsHash1: jobs[0].paramsHash,
  paramsHash2: jobs[1].paramsHash,
  apply1_1: applies[0][0].applyDigest,
  withdraw1_1: applies[0][0].withdrawDigest,
  scoreCommit1_0: scores[0][0].commitDigest,
  scoreDocHash1_0: scores[0][0].commitHash,
  shortlist1_full: shortlists.j1_full.shortDigest,
  scoresRoot1_full: shortlists.j1_full.scoresRoot,
  release1_2: applies[0][1].releaseDigest,
  ack1_2_0_true: acks.j1_a2_s0_true.ackDigest,
};
writeFileSync("test/fixtures/digests.json", JSON.stringify(digests, null, 2));
console.log(
  `fixtures written: ${applies.flat().length} applies, ${scores.flat().length} scores, ` +
    `${Object.keys(shortlists).length} shortlists, ${Object.keys(acks).length} acks`,
);
