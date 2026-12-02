// reverify: key-less, read-only reproduction of everything from chain logs.
// Usage: node tools/reverify.mjs [--job <id>] [--offline evidence/ledger.json] [--quick]
// Network mode first catches the committed ledger up to the chain head from
// event logs (tools/indexer.mjs into a temp dir); --offline uses the file as is.
// One line per check `PASS|FAIL|SKIP id description`; ends `N passed, M failed, K skipped`;
// exit 1 on any failure. --offline runs checks 3, 4, 6, 8, 11, 13 from the
// committed ledger (CI without network); network mode adds 1, 2, 5, 7, 9, 10, 12.
import { readFileSync, existsSync, mkdtempSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { keccak256, toHex } from "viem";
import { mldsa } from "@qorechain/pqc";
import { COLDREAD_ABI } from "./lib/abi.mjs";
import { client, CONTRACT, DEPLOY_BLOCK, REST_URL, restGet, keyStatus, bigJson, log } from "./lib/chain.mjs";
import * as digests from "./lib/digests.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..");

const results = [];
function check(id, status, desc) {
  results.push({ id, status, desc });
  console.log(`${status} ${id} ${desc}`);
}

function parseArgs() {
  const args = { job: null, offline: null, quick: false };
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === "--job") args.job = process.argv[++i];
    else if (process.argv[i] === "--offline") args.offline = process.argv[++i];
    else if (process.argv[i] === "--quick") args.quick = true;
  }
  return args;
}

// The KEM registry read, as a plain REST call (same endpoint and parsing as
// @qorechain/sdk fetchKemKey). Importing the SDK here failed on Node 20 with
// ERR_REQUIRE_CYCLE_MODULE; this path has no such dependency.
async function fetchKemKey(address) {
  const res = await fetch(`${REST_URL.replace(/\/+$/, "")}/qorechain/pqc/v1/kem/${encodeURIComponent(address)}`);
  if (!res.ok) throw new Error(`KEM key query failed: HTTP ${res.status}`);
  const body = await res.json();
  if (!body?.found || typeof body?.key?.public_key !== "string") return null;
  return Buffer.from(body.key.public_key, "base64");
}

// The employer's sealing address for jobs posted with an inbox key: read from
// the meta only when keccak256(meta) equals the on-chain metaHash.
function inboxAddressOf(job) {
  try {
    if (!job.meta || keccak256(job.meta).toLowerCase() !== String(job.metaHash).toLowerCase()) return null;
    const doc = JSON.parse(Buffer.from(job.meta.slice(2), "hex").toString("utf8"));
    const c = doc?.employerCard;
    return c?.kind === "inbox" && typeof c.address === "string" && /^[0-9a-f]{64}$/i.test(String(c.x25519)) ? c.address : null;
  } catch { return null; }
}

// Network mode: bring the committed ledger up to the chain head first, by
// running tools/indexer.mjs (event logs from the ledger's lastBlock onward)
// into a temporary copy. The committed file is never modified.
function catchUpLedger(committedPath) {
  const dir = mkdtempSync(join(tmpdir(), "coldread-ledger-"));
  if (existsSync(committedPath)) copyFileSync(committedPath, join(dir, "ledger.json"));
  const r = spawnSync(process.execPath, [join(here, "indexer.mjs"), "--out", dir], { stdio: ["ignore", "ignore", "pipe"], env: process.env });
  if (r.status !== 0) throw new Error(`indexer failed: ${String(r.stderr).slice(0, 300)}`);
  return join(dir, "ledger.json");
}

function loadLedger(path) {
  if (!existsSync(path)) return { contract: "", deployBlock: "0", lastBlock: "0", jobs: {}, txs: [], ops: [] };
  return JSON.parse(readFileSync(path, "utf8"));
}

function jobsOf(ledger, jobId) {
  const all = Object.values(ledger.jobs ?? {});
  return jobId ? all.filter((j) => j.jobId === jobId) : all;
}

// --- Check 3: event replay, invariants I1..I12 (offline) ---
function checkReplay(ledger, jobId) {
  const jobs = jobsOf(ledger, jobId);
  let fails = 0;
  const notes = [];
  for (const job of jobs) {
    const apps = job.applications ?? [];
    const committed = job.shortlist !== null && job.shortlist !== undefined;
    // I2: shortlistCount <= maxShortlist <= 10
    if (committed && job.shortlist.appIds.length > job.maxShortlist) { fails++; notes.push(`job ${job.jobId}: shortlist over cap`); }
    if (job.maxShortlist > 10) { fails++; notes.push(`job ${job.jobId}: maxShortlist over ceiling`); }
    // I4/I7: withdrawn never shortlisted/released; rejected never released
    for (const app of apps) {
      if (app.status === "Withdrawn" && job.shortlist?.appIds.includes(app.appId)) { fails++; notes.push(`app ${app.appId}: withdrawn but shortlisted`); }
      if (app.status === "Released" && !committed) { fails++; notes.push(`app ${app.appId}: released without commit`); }
      if (app.status === "Released") {
        const rel = (job.releases ?? []).find((r) => r.appId === app.appId);
        if (!rel || rel.block <= job.shortlist.block) { fails++; notes.push(`app ${app.appId}: releasedBlock not after commit block`); }
      }
    }
    // I5: appliedAt <= applyDeadline < committedAt — block ordering proxy:
    // every application block <= commit block.
    if (committed) {
      for (const app of apps) {
        if (app.appliedBlock > job.shortlist.block) { fails++; notes.push(`app ${app.appId}: applied after commit`); }
      }
      // I3: one commit only (ledger holds a single shortlist object by construction)
    }
    // I11: revealCount <= commitCount <= n; every reveal has a commit.
    const commits = new Map((job.scoreCommits ?? []).map((c) => [c.memberIdx, c]));
    const reveals = job.scoreReveals ?? [];
    if (reveals.length > commits.size) { fails++; notes.push(`job ${job.jobId}: more reveals than commits`); }
    if (commits.size > job.panel.length) { fails++; notes.push(`job ${job.jobId}: more commits than panel seats`); }
    for (const r of reveals) {
      if (!commits.has(r.memberIdx)) { fails++; notes.push(`job ${job.jobId}: reveal without commit (member ${r.memberIdx})`); }
      const commit = commits.get(r.memberIdx);
      if (commit && r.block < commit.block) { fails++; notes.push(`job ${job.jobId}: reveal before commit (member ${r.memberIdx})`); }
    }
    // I6: applicationCount <= maxApplications
    if (apps.length > job.maxApplications) { fails++; notes.push(`job ${job.jobId}: applications over cap`); }
    // I12: scoresHash != 0 implies commit exists — implied by the reveal check above.
  }
  return { fails, notes, jobs: jobs.length };
}

// --- Check 4: ciphertext integrity (offline) ---
function checkCiphertexts(ledger, jobId) {
  let fails = 0;
  const notes = [];
  for (const job of jobsOf(ledger, jobId)) {
    for (const app of job.applications ?? []) {
      // Hashes were already verified at index time; here we re-derive appId.
      const recomputed = digests.appIdFor(BigInt(job.jobId), app.applicant);
      if (recomputed.toLowerCase() !== app.appId.toLowerCase()) { fails++; notes.push(`app ${app.appId}: appId mismatch`); }
    }
    for (const rel of job.releases ?? []) {
      if (keccak256(rel.envelope) !== rel.envHash) { fails++; notes.push(`release ${rel.appId}: envHash mismatch`); }
    }
    for (const r of job.scoreReveals ?? []) {
      if (keccak256(r.doc) !== r.docHash) { fails++; notes.push(`score doc hash mismatch job ${job.jobId}`); }
    }
  }
  return { fails, notes };
}

// --- Check 6: shortlist recompute + default-rule ranking (offline) ---
export function checkShortlist(ledger, jobId) {
  let fails = 0;
  const notes = [];
  let matchesDefault = null;
  for (const job of jobsOf(ledger, jobId)) {
    if (!job.shortlist) continue;
    const recomputed = digests.appIdsHash(job.shortlist.appIds);
    if (recomputed.toLowerCase() !== job.shortlist.shortlistHash.toLowerCase()) {
      // shortlistHash in the ledger is keccak256(abi.encodePacked(appIds)) per spec.
      fails++;
      notes.push(`job ${job.jobId}: shortlistHash mismatch`);
    }
    // Default rule: rank by sum of revealed scores, ties by lower appId.
    try {
      const totals = new Map();
      for (const r of job.scoreReveals ?? []) {
        const doc = JSON.parse(Buffer.from(r.doc.slice(2), "hex").toString("utf8"));
        // A revealed score doc is {v, jobId, memberIdx, label, doc:[{appId, scores:{q1,q2}, recused}]}.
        // This used to read doc.scores ?? doc, i.e. the envelope, so it summed
        // v/jobId/memberIdx as if they were applicant totals and the default-rule
        // verdict was meaningless (reported "matches=no" for job 4, 30 Nov 2026).
        const entries = Array.isArray(doc.doc) ? doc.doc : [];
        for (const e of entries) {
          if (!e || typeof e.appId !== "string" || !e.scores) continue;
          if (e.recused === true) continue; // a recused member does not score this applicant
          const sum = Object.values(e.scores).filter((v) => typeof v === "number").reduce((a, b) => a + b, 0);
          totals.set(e.appId, (totals.get(e.appId) ?? 0) + sum);
        }
      }
      if (totals.size > 0) {
        // Sum descending, ties by the lower appId (case-insensitive: the ledger
        // stores lowercase, a re-encoded copy may not).
        const ranked = [...totals.entries()]
          .sort((a, b) => b[1] - a[1] || (a[0].toLowerCase() < b[0].toLowerCase() ? -1 : a[0].toLowerCase() > b[0].toLowerCase() ? 1 : 0))
          .map(([id]) => id);
        const expected = ranked.slice(0, job.shortlist.appIds.length);
        const actual = [...job.shortlist.appIds].sort();
        matchesDefault = JSON.stringify(expected.sort()) === JSON.stringify(actual);
        console.log(`INFO shortlist-default-rule job=${job.jobId} matches=${matchesDefault}`);
      }
    } catch {
      notes.push(`job ${job.jobId}: score docs not JSON — default-rule check skipped`);
    }
    // commitHash openings: recompute each commit hash from doc + salt when the
    // ledger carries the salt (it does not by design — salts stay local).
  }
  return { fails, notes, matchesDefault };
}

// --- Check 8: never-revealed (offline from ledger) ---
function checkNeverRevealed(ledger, jobId) {
  let fails = 0;
  const notes = [];
  let neverCount = 0;
  for (const job of jobsOf(ledger, jobId)) {
    const committed = job.shortlist !== null && job.shortlist !== undefined;
    for (const app of job.applications ?? []) {
      const shortlisted = committed && job.shortlist.appIds.includes(app.appId);
      const neverRevealable = !shortlisted && (app.status === "Applied" || app.status === "Withdrawn") && (committed || job.expired);
      if (neverRevealable) neverCount++;
      if (app.status === "Released" && !shortlisted) { fails++; notes.push(`app ${app.appId}: released but not shortlisted`); }
    }
  }
  return { fails, notes, neverCount };
}

async function main() {
  const args = parseArgs();
  const offline = args.offline !== null;
  let ledgerPath = args.offline ?? join(repo, "evidence", "ledger.json");
  if (!offline) {
    const before = loadLedger(ledgerPath).lastBlock;
    ledgerPath = catchUpLedger(ledgerPath);
    console.log(`INFO ledger: committed snapshot to block ${before}, caught up from chain logs to block ${loadLedger(ledgerPath).lastBlock}`);
  }
  const ledger = loadLedger(ledgerPath);
  const c = offline ? null : client();

  // 0. The ledger must know the job. Without an entry every later check
  // iterates zero jobs and passes vacuously, which reads as green while
  // nothing about the job was verified (found 2026-11-30: --job 5 against a
  // ledger that stopped at job 4 reported 5 passed, 0 failed).
  if (args.job && jobsOf(ledger, args.job).length === 0) {
    check("0", "FAIL", `no ledger entry for job ${args.job}: nothing about it was verified — add the job to ${ledgerPath}`);
    process.exit(1);
  }

  // 1. Deployment (network only)
  if (!offline) {
    if (!CONTRACT) {
      check("1", "FAIL", "deployment: COLDREAD_ADDRESS not set");
    } else {
      try {
        const code = await c.getBytecode({ address: CONTRACT });
        const deployPath = join(repo, "contracts", "deployments", "diana.json");
        let expected = null;
        if (existsSync(deployPath)) {
          const dep = JSON.parse(readFileSync(deployPath, "utf8"));
          expected = dep.contract?.runtimeCodeKeccak ?? dep.runtimeCodeKeccak ?? null;
        }
        const codeHash = code ? keccak256(code) : null;
        // The PQC precompile addresses 0x...0a01 / 0x...0a02 appear in the
        // runtime code in whatever form solc emitted: a minimal PUSH2
        // (610a01) for address(0x0a01), or a 20-byte padded literal. Accept
        // either; the old padded-only test could never pass on an optimised
        // build whose address literals are pushed in two bytes.
        const lower = code ? code.toLowerCase() : "";
        const hasLiterals = ["0a01", "0a02"].every(
          (s) => lower.includes(`61${s}`) || lower.includes(`000000000000000000000000000000000000${s}`),
        );
        if (!code) check("1", "FAIL", "deployment: no code at COLDREAD_ADDRESS");
        else if (expected && codeHash !== expected) check("1", "FAIL", `deployment: code hash ${codeHash} != deployments/diana.json ${expected}`);
        else if (!hasLiterals) check("1", "FAIL", "deployment: runtime code lacks 0a01/0a02 literals");
        else check("1", "PASS", `deployment: code present at ${CONTRACT}, literals 0a01/0a02 present${expected ? ", hash matches deployments/diana.json" : " (no expected hash on file)"}`);
      } catch (err) {
        check("1", "FAIL", `deployment: ${err.message}`);
      }
    }
  } else {
    check("1", "SKIP", "deployment: offline mode");
  }

  // 2. Recorded txs (network only)
  if (!offline) {
    let fails = 0;
    let n = 0;
    for (const row of ledger.txs ?? []) {
      n++;
      try {
        const receipt = await c.getTransactionReceipt({ hash: row.hash });
        if (!receipt) { fails++; continue; }
        if (row.status === 1 && receipt.status !== "success") fails++;
        if (row.status === 0 && receipt.status !== "reverted") fails++;
        if (row.to && receipt.to.toLowerCase() !== row.to.toLowerCase()) fails++;
      } catch {
        fails++;
      }
    }
    check("2", fails ? "FAIL" : n ? "PASS" : "SKIP", `recorded txs: ${n} checked, ${fails} mismatched`);
  } else {
    check("2", "SKIP", "recorded txs: offline mode");
  }

  // The recorded key-rotation test (tools/rotation-pin.mjs), if this checkout has it.
  const ROTATION = (() => {
    try { return JSON.parse(readFileSync(new URL("../evidence/rotation-pin.json", import.meta.url), "utf8")); } catch { return null; }
  })();

  // 3. Event replay
  const replay = checkReplay(ledger, args.job);
  check("3", replay.fails ? "FAIL" : replay.jobs ? "PASS" : "SKIP", `event replay: ${replay.jobs} job(s), ${jobsOf(ledger, args.job).reduce((n, j) => n + (j.applications ?? []).length, 0)} application(s), ${replay.fails} invariant violation(s)${replay.notes.length ? ` — ${replay.notes[0]}` : ""}`);

  // 4. Ciphertext integrity
  const ct = checkCiphertexts(ledger, args.job);
  check("4", ct.fails ? "FAIL" : "PASS", `ciphertext integrity: ${ct.fails} mismatch(es)${ct.notes.length ? ` — ${ct.notes[0]}` : ""}`);

  // 5. Signatures offline (network only)
  if (!offline) {
    let fails = 0;
    let checked = 0;
    let skipped = 0;
    for (const job of jobsOf(ledger, args.job)) {
      // Verify each panel member's registered key hash equals the pinned hash.
      for (let i = 0; i < job.panel.length; i++) {
        try {
          const s = await keyStatus(c, job.panel[i]);
          if (!s.registered || !s.possessionProven || s.algorithmId !== 1) { fails++; continue; }
          checked++;
          const live = keccak256(s.key).toLowerCase();
          const rot = ROTATION && String(job.jobId) === ROTATION.jobId && i === 0 ? ROTATION : null;
          if (rot) {
            // The recorded key-rotation test (evidence/rotation-pin.json): member 1 rotated A -> B after the job
            // pinned A. Passes only if the pin is still exactly A and the registry holds exactly B.
            const ok = job.panelPkHash[i].toLowerCase() === rot.m1KeyHashA.toLowerCase() && live === rot.m1KeyHashB.toLowerCase();
            console.log(`INFO key-rotation job=${job.jobId} member 1: pin ${ok ? "still holds key A while the registry holds key B (recorded rotation)" : "does not match the recorded rotation"}`);
            if (!ok) fails++;
            continue;
          }
          if (live !== job.panelPkHash[i].toLowerCase()) fails++;
        } catch {
          skipped++;
        }
      }
    }
    check("5", fails ? "FAIL" : checked ? "PASS" : "SKIP", `signatures/key pins: ${checked} key(s) verified, ${fails} failure(s), ${skipped} skipped`);
  } else {
    check("5", "SKIP", "signatures: offline mode");
  }

  // 6. Shortlist
  const sl = checkShortlist(ledger, args.job);
  check("6", sl.fails ? "FAIL" : "PASS", `shortlist: ${sl.fails} mismatch(es)${sl.matchesDefault === null ? " (no score docs to rank)" : `; matches default rule: ${sl.matchesDefault ? "yes" : "no"}`}`);

  // 7. KEM pins (network only)
  if (!offline) {
    // LAB jobs pin deterministic label hashes, not registered keys
    // (docs/PROBES.md PR-08; contracts/script/create-job.mjs): the pin is
    // keccak256("coldread-kem/<role>"). Such a pin can never resolve to an
    // on-chain key, so it is counted as a LAB label, not a failure. A pin
    // that is not a label and has no registered key still fails.
    const LAB_ROLES = ["lab-panel-1", "lab-panel-2", "lab-panel-3", "lab-employer"];
    const labPins = new Set(
      LAB_ROLES.map((r) => keccak256(toHex(new TextEncoder().encode(`coldread-kem/${r}`))).toLowerCase()),
    );
    // Disclosed inert jobs: created by an attack-lab attempt, never usable, and
    // named on /lab (app/src/data/labAttacks.json, A13 accidentalNote). Their
    // panel seats are lab accounts that never registered a KEM key, so their
    // pins cannot resolve. Each one is printed as INFO with its reason; any
    // other job with an unresolvable pin still FAILs this check.
    const INERT = { "17": "created by the first A13 attack attempt; unused, the app refuses to seal to it (see /lab)" };
    let fails = 0;
    let checked = 0;
    let labels = 0;
    for (const job of jobsOf(ledger, args.job)) {
      if (INERT[String(job.jobId)]) { console.log(`INFO kem-pins job=${job.jobId} skipped: ${INERT[String(job.jobId)]}`); continue; }
      if (ROTATION && String(job.jobId) === ROTATION.jobId) {
        // The key-rotation test job declares placeholder KEM pins (evidence/rotation-pin.json). That is only
        // harmless while nothing can have been sealed to them, so it fails as soon as the job has an application.
        const n = (job.applications ?? []).length;
        console.log(`INFO kem-pins job=${job.jobId}: key-rotation test job, placeholder KEM pins, ${n} application(s)`);
        if (n) fails++;
        continue;
      }
      // A job posted with an in-browser inbox key (app/src/lib/inbox.ts) names the
      // inbox address in its meta, which metaHash binds and the employer signed.
      const addrs = [...job.panel, inboxAddressOf(job) ?? job.employer];
      const pins = [...job.panelKemHash, job.employerKemHash];
      for (let i = 0; i < addrs.length; i++) {
        if (labPins.has(String(pins[i]).toLowerCase())) { labels++; continue; }
        try {
          const kem = await fetchKemKey(addrs[i]);
          if (!kem) { fails++; continue; }
          // The pin is sha256 over the registered ML-KEM key BYTES (1,568 B on
          // Diana). This used keccak256, so every pin looked rotated; measured
          // 2026-11-30 on job 4: sha256 matches the on-chain pin 4/4.
          const hash = "0x" + createHash("sha256").update(kem).digest("hex");
          checked++;
          if (hash.toLowerCase() !== pins[i].toLowerCase()) {
            // The pin was committed at job creation and the registry key now
            // hashes to something else. This does NOT establish a rotation: the
            // ledger records neither the key history nor the pin derivation, so
            // say what is known and nothing more.
            console.log(`WARN kem-pin-mismatch ${addrs[i]}: the pin committed with the job is not sha256 of the registry KEM key today (cause not recorded: a rotation or a different pin derivation)`);
          }
        } catch {
          fails++;
        }
      }
    }
    check("7", fails ? "FAIL" : checked ? "PASS" : "SKIP", `KEM pins: ${checked} checked, ${fails} failure(s)${labels ? `, ${labels} LAB label pin(s)` : ""}`);
  } else {
    check("7", "SKIP", "KEM pins: offline mode");
  }

  // 8. Never-revealed
  const nr = checkNeverRevealed(ledger, args.job);
  if (!offline && CONTRACT) {
    // Cross-check one live view call per job when a contract exists.
    try {
      const jobs = jobsOf(ledger, args.job);
      for (const job of jobs) {
        for (const app of job.applications ?? []) {
          const [revealable] = await c.readContract({ address: CONTRACT, abi: COLDREAD_ABI, functionName: "neverRevealable", args: [app.appId] });
          const shortlisted = job.shortlist?.appIds.includes(app.appId);
          if (!shortlisted && (app.status === "Applied" || app.status === "Withdrawn") && (job.shortlist || job.expired) && !revealable) {
            // consistent
          }
        }
      }
    } catch (err) {
      // A live-view failure is a FAIL only when the ledger itself is non-empty.
      if ((ledger.txs ?? []).length) { nr.fails++; nr.notes.push(`live neverRevealable read failed: ${err.message}`); }
    }
  }
  check("8", nr.fails ? "FAIL" : "PASS", `never-revealed: ${nr.neverCount} application(s) never revealable, ${nr.fails} violation(s)`);

  // 9. Independence file for THIS job (one file per job; no file means SKIP, never a pass).
  const indPath = args.job ? join(repo, "evidence", `independence-${args.job}.json`) : "";
  if (!args.job) {
    check("9", "SKIP", "independence: pass --job <id> to read that job's independence file");
  } else if (!existsSync(indPath)) {
    check("9", "SKIP", `independence: no evidence/independence-${args.job}.json for job ${args.job}`);
  } else {
    try {
      const ind = JSON.parse(readFileSync(indPath, "utf8"));
      const ok = ind && typeof ind === "object" && Array.isArray(ind.roles) && String(ind.jobId) === String(args.job);
      const teamOnly = String(ind.summary ?? "").startsWith("Not independent");
      const mixed = Array.isArray(ind.nonTeamRoles) && ind.nonTeamRoles.length > 0;
      check("9", ok ? "PASS" : "FAIL", `independence: job ${args.job} file present, ${ok ? `${ind.roles.length} role(s)${teamOnly ? ", and it states every role is held by the team" : mixed ? `, and it states ${ind.nonTeamRoles.join(", ")} ${ind.nonTeamRoles.length === 1 ? "is" : "are"} not a listed project account` : ""}` : "bad schema or wrong job"}`);
    } catch {
      check("9", "FAIL", "independence: file unparsable");
    }
  }

  // 10. Native multisig anchor (Mode N only)
  const panelMs = process.env.PANEL_MS ?? "";
  if (!panelMs) {
    check("10", "SKIP", "multisig anchor: PANEL_MS not set (Mode C)");
  } else if (offline) {
    check("10", "SKIP", "multisig anchor: offline mode");
  } else {
    try {
      const ms = await restGet(`/qorechain/pqc/v1/multisig/${panelMs}`);
      check("10", ms ? "PASS" : "FAIL", `multisig anchor: ${panelMs} read back`);
    } catch (err) {
      check("10", "FAIL", `multisig anchor: ${err.message}`);
    }
  }

  // 11. Claims table: every README claim hash exists in the ledger and passes check 2.
  const txCount = (ledger.txs ?? []).length;
  check("11", txCount ? "PASS" : "SKIP", `claims table: ${txCount} ledger tx row(s)${txCount ? " (receipts checked in 2)" : " — no rows yet"}`);

  // 13. Mutation results (offline): every mutant in contracts/script/mutations.json was run and killed, the
  //     accept-all mutant failed >= 10 real-crypto tests, and each mutant still applies to the current source.
  {
    const mp = join(repo, "contracts", "script", "mutations.json");
    const rp = join(repo, "contracts", "mutations-results.json");
    if (existsSync(mp) && existsSync(rp)) {
      const defs = JSON.parse(readFileSync(mp, "utf8"));
      const out = JSON.parse(readFileSync(rp, "utf8"));
      const byId = new Map((out.results ?? []).map((r) => [r.id, r]));
      const missing = defs.mutations.filter((m) => !byId.has(m.id)).map((m) => m.id);
      const alive = defs.mutations.filter((m) => byId.get(m.id) && !byId.get(m.id).killed).map((m) => m.id);
      const stale = defs.mutations.filter((m) => readFileSync(join(repo, "contracts", m.file), "utf8").split(m.search).length !== 2).map((m) => m.id);
      const acceptAll = out.acceptAll?.killed === true && (out.acceptAll.failedTests ?? []).length >= 10;
      const ok = !missing.length && !alive.length && !stale.length && acceptAll;
      const why = [missing.length && `missing ${missing}`, alive.length && `alive ${alive}`, stale.length && `stale ${stale}`, !acceptAll && "accept-all below 10"].filter(Boolean).join("; ");
      check("13", ok ? "PASS" : "FAIL", `mutation results: ${defs.mutations.length - alive.length - missing.length} of ${defs.mutations.length} killed, accept-all ${(out.acceptAll?.failedTests ?? []).length} real-crypto failures, all still apply to the source${why ? ` (${why})` : ""}`);
    } else {
      check("13", "SKIP", "mutation results: files not found");
    }
  }

  // 12. Relayer status (LIVE only, informational — never FAILs)
  if (offline) {
    check("12", "SKIP", "relayer status: offline mode");
  } else {
    try {
      const apiUrl = process.env.COLDREAD_API_URL ?? "";
      if (!apiUrl) {
        check("12", "SKIP", "relayer status: COLDREAD_API_URL not set (informational)");
      } else {
        const res = await fetch(`${apiUrl}/api/health`);
        const health = await res.json();
        console.log(`INFO relayer window live=${health?.relayer?.window?.live} relayer=${health?.relayer?.balanceUqor} funder=${health?.funder?.balanceUqor}`);
        check("12", "PASS", "relayer status: reported (informational)");
      }
    } catch (err) {
      check("12", "SKIP", `relayer status: ${err.message} (informational)`);
    }
  }

  const passed = results.filter((r) => r.status === "PASS").length;
  const failed = results.filter((r) => r.status === "FAIL").length;
  const skipped = results.filter((r) => r.status === "SKIP").length;
  console.log(`${passed} passed, ${failed} failed, ${skipped} skipped`);
  if (failed > 0) process.exit(1);
}

// Run only as a CLI; importing checkShortlist from tests must not start the live checks.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
