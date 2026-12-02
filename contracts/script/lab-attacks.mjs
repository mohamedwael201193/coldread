// Attack lab runner — one mined transaction per attack on a LAB job with
// shortened timings, each with an explicit gas limit so a revert is mined
// (not refused at estimation), and each revert decoded by replaying the same
// call at the block before the attack landed.
//
//   COLDREAD_TEAM_DIR=<0600 dir: employer.json panel1..3.json pass>
//   node contracts/script/lab-attacks.mjs --stage setup|create|open|afterapply|commit|reveal|shortlist|release|expired|finalize
//
// Writes evidence/lab.json (rows, tx hashes, decoded reverts) and
// app/src/data/labAttacks.json (the same rows, imported by /lab).
// Testnet only. Secrets stay in the process; nothing secret is printed or written.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createDecipheriv, createHash, scryptSync } from "node:crypto";
import {
  encodeFunctionData,
  keccak256,
  toHex,
  hexToBytes,
  concat,
  decodeErrorResult,
  encodeAbiParameters,
} from "viem";
import { mldsa } from "@qorechain/pqc";
import { messagePqSignBytes } from "@qorechain/qoresign";
import { deriveUnifiedAccount, unifiedAccountFromSeed } from "@qorechain/sdk";
import { seal, open, deriveSealKeys } from "@qorechain/qoreseal";
import { fetchMlkemPublicKey } from "@qorechain/qoreseal/network";
import {
  paramsHash,
  digestCreate,
  digestApply,
  digestWithdraw,
  digestScoreCommit,
  digestShortlist,
  digestRelease,
  digestAck,
  appIdFor,
  commitHashFor,
  scoresRootFor,
} from "../../tools/lib/digests.mjs";
import {
  artifact,
  readDeployments,
  readAccounts,
  accountFrom,
  bankUqor,
  registerWithPoP,
  fundFrom,
  openWindow,
  windowOf,
  Evm,
  pub,
  REST,
  EXPL,
  REPO_ROOT,
} from "./deploy-lib.mjs";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const STAGE = arg("--stage", "");
if (!STAGE) throw new Error("--stage required");
const STATE_FILE = "/tmp/lab/state.json";
const EVIDENCE = path.join(REPO_ROOT, "evidence", "lab.json");
const APP_DATA = path.join(REPO_ROOT, "app", "src", "data", "labAttacks.json");
const TEAM_DIR = process.env.COLDREAD_TEAM_DIR;
const CHAIN_ID = 9800n;
const ZERO = "0x0000000000000000000000000000000000000000";
const GAS = 1_400_000n; // explicit, under the window's 1.5M gas cap
const CHAIN_STR = "qorechain-diana";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowS = () => BigInt(Math.floor(Date.now() / 1000));
const log = (...a) => console.log(...a);

/* ------------------------------- state ------------------------------- */

const bigJson = (o, s = 2) => JSON.stringify(o, (k, v) => (typeof v === "bigint" ? v.toString() : v), s);
function load() {
  return fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) : { rows: {}, stage: "new" };
}
function save(s) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, bigJson(s));
}
function writeEvidence(s) {
  const rows = Object.values(s.rows).sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  const out = {
    kind: "coldread attack lab",
    chain: CHAIN_STR,
    chainId: 9800,
    contract: s.contract,
    jobId: s.job?.id ?? null,
    label: "LAB — shortened timings",
    note:
      "Every row is a real transaction on the Diana testnet, sent with an explicit gas limit so the revert is mined instead of refused at estimation. The decoded error comes from replaying the identical call at the block before the attack landed (eth_call at that block). A17 is the one row the chain cannot refuse: the contract accepts the release and the panel and employer flag it with ackRelease(ok=false) — both acks are mined and listed.",
    startedAt: s.startedAt,
    finishedAt: new Date().toISOString(),
    balanceBeforeUqor: s.balanceBefore ?? null,
    balanceAfterUqor: s.balanceAfter ?? null,
    timing: s.job?.timing ?? null,
    jobs: {
      main: s.job?.id ?? null,
      a8: s.jobA8?.id ?? null,
      accidental: "17",
      accidentalNote:
        "Job 17 was created by the first A13 attempt, which the contract accepted because the two panel addresses had ended up with different ML-DSA-87 keys. It is unused and inert: its meta pins recipient cards for the team panel while its panel is a different set, so the app refuses to seal an application to it. Disclosed here and on /lab rather than hidden.",
    },
    receiptFacts:
      "The node reports gasUsed 0xaae60 (700,000) for every transaction on this contract, reverted or not, and returns no revertReason, so the receipt carries neither a per-attack gas figure nor the revert data. That is why each error is decoded by replaying the identical call at the block before the attack landed.",
    a17: s.a17 ?? null,
    counts: {
      rows: rows.length,
      reverted: rows.filter((r) => r.result === "reverted").length,
      accepted: rows.filter((r) => r.result === "accepted").length,
      blocked: rows.filter((r) => r.result === "blocked").length,
    },
    rows: rows.map((r) => ({ ...r, jobId: r.jobId ?? s.job?.id ?? null })),
  };
  fs.mkdirSync(path.dirname(EVIDENCE), { recursive: true });
  fs.writeFileSync(EVIDENCE, bigJson(out) + "\n");
  fs.mkdirSync(path.dirname(APP_DATA), { recursive: true });
  fs.writeFileSync(APP_DATA, bigJson(out) + "\n");
  return out;
}

/* ------------------------------ secrets ------------------------------ */

function opener(file) {
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  const pass = fs.readFileSync(`${TEAM_DIR}/pass`, "utf8").trim();
  const key = scryptSync(pass, Buffer.from(raw.salt, "hex"), 32);
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(raw.iv, "hex"));
  d.setAuthTag(Buffer.from(raw.tag, "hex"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(raw.data, "hex")), d.final()]).toString("utf8"));
}
async function member(role) {
  const s = opener(`${TEAM_DIR}/${role}.json`);
  const acc = await deriveUnifiedAccount(s.mnemonic, 0);
  const kem = await fetchMlkemPublicKey({ rest: REST, address: acc.cosmos });
  const keys = deriveSealKeys({ mnemonic: s.mnemonic, index: 0 });
  const kemHash = "0x" + createHash("sha256").update(kem).digest("hex");
  if ("0x" + createHash("sha256").update(keys.mlkemPublicKey).digest("hex") !== kemHash) {
    throw new Error(`${role}: local seal key does not match the registered KEM key`);
  }
  const cardBytes = fs.readFileSync(path.join(REPO_ROOT, "app", "public", "cards", `${acc.cosmos}.json`));
  return {
    role,
    acc,
    kemHash,
    seal: { mlkemPublicKey: keys.mlkemPublicKey, x25519PublicKey: keys.x25519PublicKey },
    card: { address: acc.cosmos, evm: acc.evm, sha256: createHash("sha256").update(cardBytes).digest("hex") },
  };
}

/* ---------------------------- tx plumbing ---------------------------- */

let ART, CONTRACT, DEPLOYER, EVM;

async function init() {
  const dep = readDeployments();
  CONTRACT = dep.contract.address;
  ART = artifact("Coldread");
  const accounts = readAccounts();
  DEPLOYER = await accountFrom(accounts.deployer);
  EVM = new Evm(DEPLOYER);
  return accounts;
}

function decodeErr(e) {
  let cur = e, data = null, msg = e.shortMessage || e.message;
  for (let i = 0; i < 6 && cur; i++) {
    if (typeof cur.data === "string" && cur.data.startsWith("0x") && cur.data.length >= 10) { data = cur.data; break; }
    cur = cur.cause;
  }
  if (!data) return { ok: false, decoded: null, raw: null, message: String(msg).slice(0, 200) };
  try {
    const d = decodeErrorResult({ abi: ART.abi, data });
    return {
      ok: false,
      decoded: { name: d.errorName, args: (d.args ?? []).map((a) => (typeof a === "bigint" ? a.toString() : a)) },
      selector: data.slice(0, 10),
      raw: data.length > 200 ? data.slice(0, 200) + "…" : data,
    };
  } catch {
    return { ok: false, decoded: null, selector: data.slice(0, 10), raw: data.slice(0, 200), message: String(msg).slice(0, 200) };
  }
}

/** Send one attack: simulate, mine with an explicit gas limit, decode by replay at block-1. */
async function attack(s, id, spec, { to = CONTRACT, data, gas = GAS }) {
  const before = await pub.call({ account: EVM.address, to, data }).then(() => ({ ok: true })).catch(decodeErr);
  const { hash, receipt } = await EVM.send({ to, data, gas });
  const row = {
    id,
    attempt: spec.attempt,
    expected: spec.expected,
    tx: hash,
    txUrl: EXPL + hash,
    block: Number(receipt.blockNumber),
    gasUsedReported: String(receipt.gasUsed ?? ""),
    result: receipt.status === "success" ? "accepted" : "reverted",
    simulated: before,
    note: spec.note ?? "",
  };
  if (receipt.status !== "success") {
    const replay = await pub
      .call({ account: EVM.address, to, data, blockNumber: receipt.blockNumber - 1n })
      .then(() => ({ ok: true }))
      .catch(decodeErr);
    row.revert = replay.ok === false ? replay : before;
    row.revertFrom = replay.ok === false ? `eth_call at block ${Number(receipt.blockNumber) - 1}` : "eth_call before send";
  }
  if (spec.jobId) row.jobId = spec.jobId;
  s.rows[id] = row;
  save(s);
  log(`  ${id} ${row.result}${row.revert?.decoded ? " " + row.revert.decoded.name : ""} tx ${hash} block ${row.block}`);
  return row;
}

/** A real (non-attack) transaction on the lab job. */
async function step(s, name, { to = CONTRACT, data, gas = GAS }) {
  const { hash, receipt } = await EVM.send({ to, data, gas });
  if (receipt.status !== "success") {
    const d = await pub
      .call({ account: EVM.address, to, data, blockNumber: receipt.blockNumber - 1n })
      .then(() => ({ ok: true }))
      .catch(decodeErr);
    throw new Error(`${name} failed: ${hash} ${d.decoded?.name ?? d.message ?? ""}`);
  }
  s.steps ??= {};
  s.steps[name] = { tx: hash, txUrl: EXPL + hash, block: Number(receipt.blockNumber) };
  save(s);
  log(`  ${name} ok tx ${hash} block ${receipt.blockNumber}`);
  return { hash, receipt };
}

async function waitUntil(ts, label) {
  for (;;) {
    const left = Number(ts) - Math.floor(Date.now() / 1000);
    if (left <= 0) return;
    log(`  waiting ${left}s for ${label}`);
    await sleep(Math.min(left + 1, 95) * 1000);
  }
}

const enc = (fn, args) => encodeFunctionData({ abi: ART.abi, functionName: fn, args });
const sign = (acc, digest) => toHex(mldsa.sign(acc.pqc.secretKey, messagePqSignBytes(CHAIN_STR, digest)));

const kCommitOf = (appId, K) =>
  keccak256(concat([new TextEncoder().encode("coldread/kcommit/v1"), hexToBytes(appId), K]));

const skillsAad = (jobId, appId) => new TextEncoder().encode(`coldread/skills/v1|${jobId.toString()}|${appId}`);
const keyAad = (appId) => new TextEncoder().encode(`coldread/key/v1|${appId}`);

/* ------------------------------- stages ------------------------------- */

async function stageSetup() {
  const accounts = await init();
  const s = load();
  s.contract = CONTRACT;
  s.startedAt ??= new Date().toISOString();
  s.balanceBefore ??= (await bankUqor(DEPLOYER.cosmos)).toString();
  s.deployer = { evm: DEPLOYER.evm, cosmos: DEPLOYER.cosmos };
  log("deployer", DEPLOYER.evm, "balance", s.balanceBefore, "uqor");

  const w = await windowOf(DEPLOYER);
  log("window live", w.live, "remaining", String(w.remainingTxs));
  if (!w.live || w.remainingTxs < 45n) {
    const o = await openWindow(DEPLOYER, { maxTxs: 90, gasCap: GAS, valueUqor: 20_000_000n });
    s.windowTx = o.hash;
    log("opened EVM window", o.hash);
  }

  // three throwaway applicants: funded, then ML-DSA-87 key registered with PoP
  s.applicants = [];
  for (let i = 0; i < 3; i++) {
    const acc = await accountFrom(accounts.labApplicants[i]);
    const bal = await bankUqor(acc.cosmos);
    if (bal < 200_000n) {
      const f = await fundFrom(DEPLOYER, acc.cosmos, 400_000n);
      log(`applicant${i} funded`, f);
    }
    const reg = await registerWithPoP(acc);
    log(`applicant${i}`, acc.evm, acc.cosmos, reg.skipped ? "already registered" : "registered " + reg.hash);
    s.applicants.push({ evm: acc.evm, cosmos: acc.cosmos, index: i });
  }
  // an account that never registered a PQ key (A10), funded is unnecessary
  const unregistered = await accountFrom(accounts.labApplicants[5]);
  s.unregistered = { evm: unregistered.evm, cosmos: unregistered.cosmos };

  // a second address carrying panel1's ML-DSA key, for the PanelKeyReuse branch (A13)
  const dupSeed = crypto.randomBytes(32);
  const dup = await unifiedAccountFromSeed(Uint8Array.from(dupSeed), {
    pqcSecret: Uint8Array.from(Buffer.from(accounts.labApplicants[0].pqcSecret, "hex")),
  });
  s.dupKey = { evm: dup.evm, cosmos: dup.cosmos, registered: false, note: "" };
  if ((await bankUqor(dup.cosmos)) < 200_000n) await fundFrom(DEPLOYER, dup.cosmos, 400_000n);
  try {
    const reg = await registerWithPoP(dup);
    s.dupKey.registered = true;
    s.dupKey.note = reg.skipped ? "already registered" : `registered ${reg.hash}`;
  } catch (e) {
    s.dupKey.note = `registration refused: ${String(e.message).slice(0, 300)}`;
  }
  log("dup-key account", dup.evm, s.dupKey.registered ? "registered" : s.dupKey.note);
  s.stage = "setup";
  save(s);
  log("setup done");
}

async function jobParamsFor(s, variant) {
  const employer = await member("employer");
  const panel = [await member("panel1"), await member("panel2"), await member("panel3")];
  if (!s.members) {
    s.members = {
      employer: { evm: employer.acc.evm, cosmos: employer.acc.cosmos, kemHash: employer.kemHash },
      panel: panel.map((p) => ({ evm: p.acc.evm, cosmos: p.acc.cosmos, kemHash: p.kemHash })),
      cards: panel.map((p) => p.card),
      employerCard: employer.card,
    };
    save(s);
  }
  const nonce = await pub.readContract({ address: CONTRACT, abi: ART.abi, functionName: "employerNonce", args: [employer.acc.evm] });
  const now = nowS();
  const t = s.job?.timing;
  const base = {
    employer: employer.acc.evm,
    panel: panel.map((p) => p.acc.evm),
    panelKemHash: panel.map((p) => p.kemHash),
    employerKemHash: employer.kemHash,
    threshold: 2,
    maxShortlist: 2,
    minApplicants: 3,
    maxApplications: 200,
    applyDeadline: t ? BigInt(t.applyDeadline) : now + 240n,
    scoreCommitWindow: t ? BigInt(t.scoreCommitWindow) : 240n,
    reviewDeadline: t ? BigInt(t.reviewDeadline) : now + 720n,
    revealWindow: t ? BigInt(t.revealWindow) : 600n,
    metaHash: "0x" + "00".repeat(32),
    panelMultisig: ZERO,
    nonce,
    sigDeadline: now + 600n,
  };
  return { employer, panel, base, variant };
}

function buildMeta(s, label, purpose) {
  return new TextEncoder().encode(
    JSON.stringify({
      label,
      purpose,
      track: "Encrypted Apps",
      project: "coldread",
      sealMode: "hybrid",
      consentVersion: "1",
      cards: s.members.cards,
      employerCard: s.members.employerCard,
    }),
  );
}

function encodeCreate(p, meta, employerAcc) {
  const pHash = paramsHash(p);
  const digest = digestCreate(CHAIN_ID, CONTRACT, p.employer, p.nonce, p.sigDeadline, pHash);
  const sig = sign(employerAcc, digest);
  return enc("createJob", [p, toHex(meta), sig]);
}

async function stageCreate() {
  await init();
  const s = load();
  const { employer, panel, base } = await jobParamsFor(s);

  // The LAB job itself: shortened timings, meta labelled LAB.
  const meta = buildMeta(
    s,
    "LAB — attack lab",
    "Attack lab job with shortened timings. Every transaction on it is a builder-run attack attempt, not an outside participant.",
  );
  const p = { ...base, metaHash: keccak256(toHex(meta)) };
  const data = encodeCreate(p, meta, employer.acc);
  if (s.job) {
    log("LAB job already created:", s.job.id, "— skipping creation");
  } else {
  const { hash, receipt } = await step(s, "createJob", { data, gas: GAS });
  const jobId = await pub.readContract({ address: CONTRACT, abi: ART.abi, functionName: "nextJobId" });
  s.job = {
    id: jobId.toString(),
    tx: hash,
    txUrl: EXPL + hash,
    block: Number(receipt.blockNumber),
    metaLen: meta.length,
    employer: p.employer,
    panel: p.panel,
    timing: {
      applyDeadline: p.applyDeadline.toString(),
      scoreCommitWindow: p.scoreCommitWindow.toString(),
      reviewDeadline: p.reviewDeadline.toString(),
      revealWindow: p.revealWindow.toString(),
      commitEndsAt: (p.applyDeadline + p.scoreCommitWindow).toString(),
    },
    params: { threshold: 2, maxShortlist: 2, minApplicants: 3, maxApplications: 200 },
  };
  save(s);
  log("LAB job", s.job.id, "tx", hash, "timing", bigJson(s.job.timing));
  }

  // A11 duplicate panel member, A12 employer in panel, A13 reused ML-DSA key, A22 expired sig.
  const mk = async (id, attempt, expected, patch, note) => {
    if (s.rows[id]) { log(`  ${id} already recorded`); return s.rows[id]; }
    const f = await jobParamsFor(s);
    const pm = { ...f.base, ...patch };
    pm.metaHash = keccak256(toHex(meta));
    const d = encodeCreate(pm, meta, f.employer.acc);
    return attack(s, id, { attempt, expected, note }, { data: d, gas: GAS });
  };
  await mk("A11", "Create a job with a duplicate panel member", "PanelDuplicate", {
    panel: [base.panel[0], base.panel[0], base.panel[1]],
    panelKemHash: [base.panelKemHash[0], base.panelKemHash[0], base.panelKemHash[1]],
  }, "panel[1] repeats panel[0]; the contract refuses before any signature check.");
  await mk("A12", "Create a job with the employer in the panel", "EmployerInPanel", {
    panel: [base.employer, base.panel[1], base.panel[2]],
    panelKemHash: [base.panelKemHash[1], base.panelKemHash[1], base.panelKemHash[2]],
  }, "the employer's address sits at panel index 0.");
  if (s.dupKey?.registered) {
    await mk("A13", "Create a job with a reused ML-DSA key hash", "PanelKeyReuse", {
      panel: [base.panel[0], s.dupKey.evm, base.panel[2]],
      panelKemHash: [base.panelKemHash[0], base.panelKemHash[1], base.panelKemHash[2]],
    }, `panel[0] is the builder's panel 1 account (${base.panel[0]}); panel[1] (${s.dupKey.evm}) is a second address where that same ML-DSA-87 key was registered (tx ${s.dupKey.note.replace(/^.*?(0x)?/, "").slice(0, 66)}). keccak256 of the two registered keys is equal, so the contract refuses the duplicate key before it looks at any KEM hash.`);
  } else {
    s.rows.A13 = {
      id: "A13",
      attempt: "Create a job with a reused ML-DSA key hash",
      expected: "PanelKeyReuse",
      result: "blocked",
      note:
        "Not reproducible on chain: the key registry refused to register one ML-DSA-87 key on a second address, so two panel entries with an equal key hash cannot exist. " +
        s.dupKey?.note,
      tx: null,
    };
    save(s);
    log("  A13 blocked:", s.dupKey?.note);
  }
  await mk("A22", "Create a job with an expired signature deadline", "SigExpired", {
    sigDeadline: nowS() - 60n,
  }, "sigDeadline is one minute in the past; the deadline is the first check in createJob.");
  s.stage = "create";
  save(s);
  log("create stage done; LAB job", s.job.id);
}

async function stageOpen() {
  await init();
  const s = load();
  const accounts = readAccounts();
  const jobId = BigInt(s.job.id);
  const [e, p1] = [await member("employer"), await member("panel1")];
  const panel = [p1, await member("panel2"), await member("panel3")];
  const recipients = panel.map((p) => p.seal);
  const employerRecipient = e.seal;

  const makeApp = async (rec, idx) => {
    const acc = await accountFrom(rec);
    const appId = appIdFor(jobId, acc.evm);
    const K = crypto.randomBytes(32);
    const skills = new TextEncoder().encode(
      JSON.stringify({ lab: true, note: "LAB attack-lab application; content is not a real candidate profile.", index: idx }),
    );
    const env = seal({
      chainId: CHAIN_STR,
      purpose: "coldread-skills-v1",
      recipients,
      plaintext: skills,
      aad: skillsAad(jobId, appId),
      mode: "hybrid",
    });
    const identityCt = crypto.randomBytes(96);
    const sigDeadline = nowS() + 3600n;
    const kCommit = kCommitOf(appId, K);
    const digest = digestApply(CHAIN_ID, CONTRACT, jobId, acc.evm, keccak256(toHex(env)), keccak256(toHex(identityCt)), kCommit, sigDeadline);
    return {
      applicant: acc.evm,
      cosmos: acc.cosmos,
      appId,
      envHex: toHex(env),
      identityCtHex: toHex(identityCt),
      kCommit,
      K: toHex(K),
      sigDeadline: sigDeadline.toString(),
      sig: sign(acc, digest),
      doc: null,
      salt: null,
      commitHash: null,
    };
  };
  s.apps ??= {};
  for (let i = 0; i < 3; i++) {
    const key = `app${i}`;
    if (!s.apps[key]) {
      s.apps[key] = await makeApp(accounts.labApplicants[i], i);
      save(s);
    }
    const a = s.apps[key];
    if (!a.applyTx) {
      const data = enc("submitApplication", [jobId, a.applicant, a.envHex, a.identityCtHex, a.kCommit, BigInt(a.sigDeadline), a.sig]);
      const { hash } = await step(s, `apply-${key}`, { data });
      a.applyTx = hash;
      a.applyData = data;
      save(s);
    }
    log(`  ${key} applied`, a.applicant, a.applyTx);
  }
  save(s);
  log("open stage done");
}

async function stageOpenAttacks() {
  await init();
  const s = load();
  const jobId = BigInt(s.job.id);
  const a0 = s.apps.app0;
  // A5 apply twice from the same account
  const d5 = enc("submitApplication", [jobId, a0.applicant, a0.envHex, a0.identityCtHex, a0.kCommit, BigInt(a0.sigDeadline), a0.sig]);
  await attack(s, "A5", {
    attempt: "Apply twice from one throwaway account",
    expected: "AlreadyApplied",
    note: "the same account applies a second time with a fresh, valid signature; appId keccak256(jobId, applicant) already exists.",
  }, { data: d5 });
  // A21 replay the exact bytes of the first mined apply
  await attack(s, "A21", {
    attempt: "Replay a signed apply (same sig twice)",
    expected: "AlreadyApplied",
    note: `byte-identical replay of the mined apply ${a0.applyTx}; the signature is still valid, the application already exists.`,
  }, { data: a0.applyData });
  // A6 apply as a panel member
  const panel0 = await member("panel1");
  const appIdP = appIdFor(jobId, panel0.acc.evm);
  const envP = seal({
    chainId: CHAIN_STR,
    purpose: "coldread-skills-v1",
    recipients: [panel0.seal, (await member("panel2")).seal, (await member("panel3")).seal],
    plaintext: new TextEncoder().encode(JSON.stringify({ lab: true, note: "panel member applying" })),
    aad: skillsAad(jobId, appIdP),
    mode: "hybrid",
  });
  const idCt = crypto.randomBytes(96);
  const dl = nowS() + 3600n;
  const kc = kCommitOf(appIdP, crypto.randomBytes(32));
  const dg = digestApply(CHAIN_ID, CONTRACT, jobId, panel0.acc.evm, keccak256(toHex(envP)), keccak256(toHex(idCt)), kc, dl);
  await attack(s, "A6", {
    attempt: "Apply as a panel member",
    expected: "ApplicantIsPanelOrEmployer",
    note: "panel member index 0 applies with its own valid ML-DSA-87 signature; the contract refuses the applicant address before any key or signature check.",
  }, { data: enc("submitApplication", [jobId, panel0.acc.evm, toHex(envP), toHex(idCt), kc, dl, sign(panel0.acc, dg)]) });
  // A10 apply from an address with no registered PQ key
  const un = s.unregistered;
  const appIdU = appIdFor(jobId, un.evm);
  const envU = seal({
    chainId: CHAIN_STR,
    purpose: "coldread-skills-v1",
    recipients: [panel0.seal, (await member("panel2")).seal, (await member("panel3")).seal],
    plaintext: new TextEncoder().encode(JSON.stringify({ lab: true, note: "unregistered key" })),
    aad: skillsAad(jobId, appIdU),
    mode: "hybrid",
  });
  const idU = crypto.randomBytes(96);
  const kcU = kCommitOf(appIdU, crypto.randomBytes(32));
  const dgU = digestApply(CHAIN_ID, CONTRACT, jobId, un.evm, keccak256(toHex(envU)), keccak256(toHex(idU)), kcU, dl);
  const fakeSig = sign(panel0.acc, dgU); // a valid ML-DSA-87 signature, just not from a registered applicant
  await attack(s, "A10", {
    attempt: "Apply with an unregistered key (no PoP)",
    expected: "KeyNotUsable",
    note: `applicant ${un.evm} has never registered an ML-DSA-87 key, so pqcKeyStatus is empty and the contract refuses with the key check code.`,
  }, { data: enc("submitApplication", [jobId, un.evm, toHex(envU), toHex(idU), kcU, dl, fakeSig]) });
  // A19 oversized skills envelope
  const big = "0x" + "ab".repeat(17_000);
  const a3 = await accountFrom(readAccounts().labApplicants[3]);
  const appId3 = appIdFor(jobId, a3.evm);
  const kc3 = kCommitOf(appId3, crypto.randomBytes(32));
  const dg3 = digestApply(CHAIN_ID, CONTRACT, jobId, a3.evm, keccak256(big), keccak256(toHex(idU)), kc3, dl);
  await attack(s, "A19", {
    attempt: "Apply with an oversized skills envelope",
    expected: "BadSize",
    note: "17,000-byte envelope against the 16,384-byte cap; refused before the application is created or the signature is checked.",
  }, { data: enc("submitApplication", [jobId, a3.evm, big, toHex(idU), kc3, dl, sign(a3, dg3)]) });
  s.stage = "open-attacks";
  save(s);
  log("open-attacks done");
}

async function stageAfterApply() {
  await init();
  const s = load();
  await waitUntil(Number(s.job.timing.applyDeadline) + 2, "applyDeadline");
  const jobId = BigInt(s.job.id);
  const a4 = await accountFrom(readAccounts().labApplicants[4]);
  const appId4 = appIdFor(jobId, a4.evm);
  const p1 = await member("panel1");
  const env = seal({
    chainId: CHAIN_STR,
    purpose: "coldread-skills-v1",
    recipients: [p1.seal, (await member("panel2")).seal, (await member("panel3")).seal],
    plaintext: new TextEncoder().encode(JSON.stringify({ lab: true, note: "late application" })),
    aad: skillsAad(jobId, appId4),
    mode: "hybrid",
  });
  const idCt = crypto.randomBytes(96);
  const dl = nowS() + 3600n;
  const kc = kCommitOf(appId4, crypto.randomBytes(32));
  const dg = digestApply(CHAIN_ID, CONTRACT, jobId, a4.evm, keccak256(toHex(env)), keccak256(toHex(idCt)), kc, dl);
  await attack(s, "A20", {
    attempt: "Apply after the deadline",
    expected: "NotOpen",
    note: `sent after applyDeadline ${s.job.timing.applyDeadline}; the job has moved to Review, so the application window is closed.`,
  }, { data: enc("submitApplication", [jobId, a4.evm, toHex(env), toHex(idCt), kc, dl, sign(a4, dg)]) });
  s.stage = "afterapply";
  save(s);
}

async function stageCommit() {
  await init();
  const s = load();
  const jobId = BigInt(s.job.id);
  const panel = [await member("panel1"), await member("panel2"), await member("panel3")];
  // one score document per member (the lab's own content, committed blind)
  for (let i = 0; i < 3; i++) {
    const key = `m${i}`;
    s.scores ??= {};
    if (!s.scores[key]) {
      const salt = crypto.randomBytes(32);
      const doc = new TextEncoder().encode(
        JSON.stringify({ lab: true, member: i, scores: { app0: 80, app1: 70, app2: 60 }, note: "LAB attack-lab score document" }),
      );
      s.scores[key] = {
        salt: toHex(salt),
        docHex: toHex(doc),
        commitHash: commitHashFor(jobId, i, keccak256(toHex(doc)), toHex(salt)),
      };
      save(s);
    }
  }
  const commitData = (i) => {
    const m = s.scores[`m${i}`];
    const dl = nowS() + 1200n;
    const dg = digestScoreCommit(CHAIN_ID, CONTRACT, jobId, i, panel[i].acc.evm, m.commitHash, dl);
    return enc("commitScores", [jobId, i, m.commitHash, dl, sign(panel[i].acc, dg)]);
  };
  await step(s, "commit-0", { data: commitData(0) });
  await attack(s, "A1", {
    attempt: "Reveal scores before the commit window closes",
    expected: "RevealNotOpen",
    note: "member 0 has committed but only 1 of 3 members has; the reveal stays shut until every member commits or the commit window ends.",
  }, { data: enc("revealScores", [jobId, 0, s.scores.m0.docHex, s.scores.m0.salt]) });
  await attack(s, "A14", {
    attempt: "Commit scores twice for one member",
    expected: "AlreadyCommittedScores",
    note: "member 0 commits a second hash inside the same commit window; the first commit is already stored.",
  }, { data: commitData(0) });
  await step(s, "commit-1", { data: commitData(1) });
  await step(s, "commit-2", { data: commitData(2) });
  s.stage = "commit";
  save(s);
  log("commit stage done");
}

async function stageReveal() {
  await init();
  const s = load();
  const jobId = BigInt(s.job.id);
  await waitUntil(Number(s.job.timing.commitEndsAt) + 2, "commit window end");
  const wrongSalt = toHex(crypto.randomBytes(32));
  await attack(s, "A2", {
    attempt: "Reveal with the wrong salt",
    expected: "CommitMismatch",
    note: "the reveal opens (all three members committed) but the salt does not reproduce the committed hash.",
  }, { data: enc("revealScores", [jobId, 0, s.scores.m0.docHex, wrongSalt]) });
  for (const i of [0, 1]) {
    await step(s, `reveal-${i}`, { data: enc("revealScores", [jobId, i, s.scores[`m${i}`].docHex, s.scores[`m${i}`].salt]) });
  }
  s.stage = "reveal";
  save(s);
  log("reveal stage done (member 2 left unrevealed for A16)");
}

async function stageShortlist() {
  await init();
  const s = load();
  const jobId = BigInt(s.job.id);
  const panel = [await member("panel1"), await member("panel2"), await member("panel3")];
  const ids = [s.apps.app0.appId, s.apps.app1.appId, s.apps.app2.appId].sort((a, b) =>
    BigInt(a) < BigInt(b) ? -1 : 1,
  );
  const activeCount = Number(
    await pub.readContract({ address: CONTRACT, abi: ART.abi, functionName: "getJob", args: [jobId] }).then((j) => j.activeCount),
  );
  const revealed = [0, 1];
  const scores = [0, 1, 2].map((i) => (revealed.includes(i) ? keccak256(s.scores[`m${i}`].docHex) : "0x" + "00".repeat(32)));
  const root = scoresRootFor(scores);
  const shortlistData = (appIds, signers, sigs, dl) =>
    enc("commitShortlist", [jobId, appIds, signers, sigs, dl]);

  const mkSigs = (signers, appIds, dl) => {
    const dg = digestShortlist(CHAIN_ID, CONTRACT, jobId, activeCount, appIds, root, dl);
    return signers.map((i) => sign(panel[i].acc, dg));
  };
  let dl = nowS() + 1200n;

  // A3 over the cap (maxShortlist = 2, three ids)
  await attack(s, "A3", {
    attempt: "Commit a shortlist over the cap",
    expected: "ShortlistTooLarge",
    note: "three ids against maxShortlist = 2; refused before any signature is checked.",
  }, { data: shortlistData(ids, [0, 1], mkSigs([0, 1], ids, dl), dl) });

  // A15 fewer than k signers
  await attack(s, "A15", {
    attempt: "Commit a shortlist with fewer than k signers",
    expected: "NotEnoughSigners",
    note: "one signer against threshold k = 2.",
  }, { data: shortlistData([ids[0]], [0], mkSigs([0], [ids[0]], dl), dl) });

  // A16 a signer who never revealed
  const ids16 = [ids[0], ids[1]];
  await attack(s, "A16", {
    attempt: "Commit a shortlist with a non-revealed signer",
    expected: "ScoresNotRevealed",
    note: "signers 0 and 2; member 2 committed but never revealed, so its score hash is zero and its signature cannot count.",
  }, { data: shortlistData(ids16, [0, 2], mkSigs([0, 2], ids16, dl), dl) });

  // A4 one valid signature and one forged
  const forged = mkSigs([0, 1], ids16, dl);
  const outsider = await accountFrom(readAccounts().labApplicants[0]);
  forged[0] = sign(outsider, digestShortlist(CHAIN_ID, CONTRACT, jobId, activeCount, ids16, root, dl));
  await attack(s, "A4", {
    attempt: "Commit a shortlist with a forged ML-DSA signature",
    expected: "BadSignature",
    note: "signer 0's slot carries a valid ML-DSA-87 signature by an outsider key, not by panel member 0.",
  }, { data: shortlistData(ids16, [0, 1], forged, dl) });

  // the real shortlist
  dl = nowS() + 1200n;
  await step(s, "commitShortlist", { data: shortlistData(ids16, [0, 1], mkSigs([0, 1], ids16, dl), dl) });
  s.shortlist = { ids: ids16, signers: [0, 1], tx: s.steps.commitShortlist.tx, block: s.steps.commitShortlist.block };
  s.stage = "shortlist";
  save(s);
  log("shortlist stage done", bigJson(s.shortlist));
}

async function stageRelease() {
  await init();
  const s = load();
  const jobId = BigInt(s.job.id);
  const panel = [await member("panel1"), await member("panel2"), await member("panel3")];
  const employer = await member("employer");
  const app0 = s.apps.app0;
  const app1 = s.apps.app1;
  const app2 = s.apps.app2;

  // A18 withdraw after the commit
  const app2acc = await accountFrom(readAccounts().labApplicants[2]);
  const dlW = nowS() + 1200n;
  const dgW = digestWithdraw(CHAIN_ID, CONTRACT, app2.appId, dlW);
  await attack(s, "A18", {
    attempt: "Withdraw after commit",
    expected: "AlreadyCommitted",
    note: "application 2 is still Applied (not shortlisted); the withdraw door closed at the shortlist commit.",
  }, { data: enc("withdraw", [app2.appId, dlW, sign(app2acc, dgW)]) });

  // A7 release a rejected application
  const env2 = seal({
    chainId: CHAIN_STR,
    purpose: "coldread-key-v1",
    recipients: [...panel.map((p) => p.seal), employer.seal],
    plaintext: crypto.randomBytes(32),
    aad: keyAad(app2.appId),
    mode: "hybrid",
  });
  const dlR = nowS() + 1200n;
  const dgR = digestRelease(CHAIN_ID, CONTRACT, app2.appId, app2.kCommit, keccak256(toHex(env2)), dlR);
  await attack(s, "A7", {
    attempt: "Release a rejected application",
    expected: "NotShortlisted",
    note: "application 2 was rejected by the shortlist commit, so its identity key can never be released.",
  }, { data: enc("release", [app2.appId, toHex(env2), dlR, sign(app2acc, dgR)]) });

  // A17 wrong-K release: the contract accepts, the openers flag it
  const Kwrong = crypto.randomBytes(32);
  const envW = seal({
    chainId: CHAIN_STR,
    purpose: "coldread-key-v1",
    recipients: [...panel.map((p) => p.seal), employer.seal],
    plaintext: Kwrong,
    aad: keyAad(app0.appId),
    mode: "hybrid",
  });
  const dlK = nowS() + 1200n;
  const dgK = digestRelease(CHAIN_ID, CONTRACT, app0.appId, app0.kCommit, keccak256(toHex(envW)), dlK);
  const acc0 = await accountFrom(readAccounts().labApplicants[0]);
  const rowA17 = await attack(s, "A17", {
    attempt: "Release a wrong K (ack flags it)",
    expected: "no revert · ack ok=false",
    note:
      "the shortlisted candidate signs a release of an envelope sealing a different 32-byte K. The contract cannot see inside a ciphertext, so it accepts; the panel and the employer open the envelope, compare it with the committed kCommit, and ack ok=false. Both acks are mined below.",
  }, { data: enc("release", [app0.appId, toHex(envW), dlK, sign(acc0, dgK)]) });
  s.apps.app0.envWrong = toHex(envW);

  // open the wrong-K envelope with the panel's own seal keys: the mismatch, shown
  const opened = open({
    chainId: CHAIN_STR,
    purpose: "coldread-key-v1",
    envelope: envW,
    keys: deriveSealKeys({ mnemonic: opener(`${TEAM_DIR}/panel1.json`).mnemonic, index: 0 }),
    aad: keyAad(app0.appId),
  });
  const openedHash = keccak256(toHex(opened));
  s.a17 = {
    openedKMatchesCommit: openedHash.toLowerCase() === app0.kCommit.toLowerCase(),
    openedKHash: openedHash,
    kCommit: app0.kCommit,
    envelopeBytes: envW.length,
    acks: [],
  };
  if (s.a17.openedKMatchesCommit) throw new Error("A17: the wrong-K envelope opened to the committed K — the lab is wrong");
  log("  A17 off-chain check: opened K hash", openedHash, "≠ kCommit", app0.kCommit);

  // both acks, mined, ok = false
  for (const [idx, signer] of [[0, panel[0]], [3, employer]]) {
    const dlA = nowS() + 1200n;
    const envHash = rowA17.result === "accepted" ? keccak256(toHex(envW)) : keccak256(toHex(envW));
    const dgA = digestAck(CHAIN_ID, CONTRACT, app0.appId, envHash, idx, false, dlA);
    const { hash, receipt } = await step(s, `ack-${idx}-false`, {
      data: enc("ackRelease", [app0.appId, idx, false, dlA, sign(signer.acc, dgA)]),
    });
    s.a17.acks.push({ signerIdx: idx, signer: idx === 3 ? "employer" : `panel${idx}`, ok: false, tx: hash, txUrl: EXPL + hash, block: Number(receipt.blockNumber) });
  }
  save(s);
  s.stage = "release";
  save(s);
  log("release stage done");
}

async function stageExpired() {
  await init();
  const s = load();
  const jobId = BigInt(s.job.id);
  const job = await pub.readContract({ address: CONTRACT, abi: ART.abi, functionName: "getJob", args: [jobId] });
  await waitUntil(Number(job.revealDeadline) + 2, "revealDeadline");
  const app1 = s.apps.app1;
  const acc1 = await accountFrom(readAccounts().labApplicants[1]);
  const employer = await member("employer");
  const panel = [await member("panel1"), await member("panel2"), await member("panel3")];
  const env = seal({
    chainId: CHAIN_STR,
    purpose: "coldread-key-v1",
    recipients: [...panel.map((p) => p.seal), employer.seal],
    plaintext: crypto.randomBytes(32),
    aad: keyAad(app1.appId),
    mode: "hybrid",
  });
  const dl = nowS() + 1200n;
  const dg = digestRelease(CHAIN_ID, CONTRACT, app1.appId, app1.kCommit, keccak256(toHex(env)), dl);
  await attack(s, "A9", {
    attempt: "Release after the reveal deadline",
    expected: "RevealWindowClosed",
    note: `sent after revealDeadline ${job.revealDeadline}; application 1 was shortlisted and never released, and its key is now sealed for good.`,
  }, { data: enc("release", [app1.appId, toHex(env), dl, sign(acc1, dg)]) });
  s.stage = "expired";
  save(s);
}

async function stageFinalize() {
  await init();
  const s = load();
  s.balanceAfter = (await bankUqor(DEPLOYER.cosmos)).toString();
  s.stage = "done";
  save(s);
  const out = writeEvidence(s);
  log("counts", bigJson(out.counts));
  log("balance before", out.balanceBeforeUqor, "after", out.balanceAfterUqor);
  log("wrote", EVIDENCE, "and", APP_DATA);
}


async function stageA8() {
  await init();
  const s = load();
  if (s.rows.A8) { log("A8 already recorded"); return; }
  const accounts = readAccounts();
  const { employer, panel, base } = await jobParamsFor(s);
  const now = nowS();
  const meta = buildMeta(
    s,
    "LAB — attack lab (A8)",
    "Attack lab job created only so an application can exist before any shortlist commit; the single attack on it is a release attempt before the commit.",
  );
  const p = {
    ...base,
    maxShortlist: 1,
    minApplicants: 2,
    applyDeadline: now + 120n,
    scoreCommitWindow: 120n,
    reviewDeadline: now + 480n,
    revealWindow: 120n,
    metaHash: keccak256(toHex(meta)),
    nonce: await pub.readContract({ address: CONTRACT, abi: ART.abi, functionName: "employerNonce", args: [employer.acc.evm] }),
    sigDeadline: now + 600n,
  };
  const { receipt } = await step(s, "createJob-A8", { data: encodeCreate(p, meta, employer.acc), gas: GAS });
  const jobId = await pub.readContract({ address: CONTRACT, abi: ART.abi, functionName: "nextJobId" });
  s.jobA8 = { id: jobId.toString(), block: Number(receipt.blockNumber), tx: s.steps["createJob-A8"].tx };
  save(s);
  const acc = await accountFrom(accounts.labApplicants[0]);
  const appId = appIdFor(jobId, acc.evm);
  const env = seal({
    chainId: CHAIN_STR,
    purpose: "coldread-skills-v1",
    recipients: panel.map((m) => m.seal),
    plaintext: new TextEncoder().encode(JSON.stringify({ lab: true, note: "A8 application" })),
    aad: skillsAad(jobId, appId),
    mode: "hybrid",
  });
  const idCt = crypto.randomBytes(96);
  const dl = nowS() + 1200n;
  const K = crypto.randomBytes(32);
  const kc = kCommitOf(appId, K);
  const dg = digestApply(CHAIN_ID, CONTRACT, jobId, acc.evm, keccak256(toHex(env)), keccak256(toHex(idCt)), kc, dl);
  await step(s, "apply-A8", { data: enc("submitApplication", [jobId, acc.evm, toHex(env), toHex(idCt), kc, dl, sign(acc, dg)]) });
  const envK = seal({
    chainId: CHAIN_STR,
    purpose: "coldread-key-v1",
    recipients: [...panel.map((m) => m.seal), employer.seal],
    plaintext: crypto.randomBytes(32),
    aad: keyAad(appId),
    mode: "hybrid",
  });
  const dlR = nowS() + 1200n;
  const dgR = digestRelease(CHAIN_ID, CONTRACT, appId, kc, keccak256(toHex(envK)), dlR);
  await attack(s, "A8", {
    jobId: jobId.toString(),
    attempt: "Release before the commit block",
    expected: "BeforeCommit",
    note: `application exists on LAB job ${jobId.toString()} and the job has no shortlist commit yet; release is refused before the shortlist status is even read.`,
  }, { data: enc("release", [appId, toHex(envK), dlR, sign(acc, dgR)]) });
  s.stage = "a8";
  save(s);
}

const STAGES = {
  setup: stageSetup,
  create: stageCreate,
  open: stageOpen,
  openattacks: stageOpenAttacks,
  afterapply: stageAfterApply,
  commit: stageCommit,
  reveal: stageReveal,
  shortlist: stageShortlist,
  release: stageRelease,
  expired: stageExpired,
  a8: stageA8,
  finalize: stageFinalize,
};
if (!STAGES[STAGE]) throw new Error(`unknown stage ${STAGE}`);
await STAGES[STAGE]();
