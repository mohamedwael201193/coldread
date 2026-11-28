// indexer: rebuild evidence/ledger.json + evidence/ciphertexts/ from chain logs.
// Source of truth is the contract's event logs; the ledger is a derived,
// re-verifiable mirror (hashes checked against on-chain values).
// Usage: node tools/indexer.mjs --from <deployBlock> [--job <id>] [--out <dir>]
// Idempotent and resumable: re-reads the existing ledger and continues from
// its lastBlock. Throttled with exponential back-off (shared rate limit).
import { parseEventLogs, keccak256, toHex } from "viem";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { COLDREAD_ABI } from "./lib/abi.mjs";
import { client, CONTRACT, DEPLOY_BLOCK, restGet, sleep, bigJson, log } from "./lib/chain.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..");

function parseArgs() {
  const args = { from: null, job: null, out: join(repo, "evidence") };
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === "--from") args.from = BigInt(process.argv[++i]);
    else if (process.argv[i] === "--job") args.job = process.argv[++i];
    else if (process.argv[i] === "--out") args.out = process.argv[++i];
  }
  return args;
}

function emptyLedger(from) {
  return {
    contract: CONTRACT, deployBlock: from.toString(), generatedAt: new Date().toISOString(),
    lastBlock: (from - 1n).toString(), jobs: {}, txs: [], ops: [],
  };
}

function loadLedger(out, from) {
  const path = join(out, "ledger.json");
  if (!existsSync(path)) return emptyLedger(from);
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return emptyLedger(from);
  }
}

function hashBytes(hex) {
  return keccak256(hex);
}

function applyEvent(ledger, out, e) {
  const a = e.args;
  const jobId = a.jobId !== undefined ? String(a.jobId) : "";
  switch (e.eventName) {
    case "JobCreated": {
      ledger.jobs[jobId] = {
        jobId, employer: a.employer, panel: a.panel, threshold: a.threshold,
        maxShortlist: a.maxShortlist, minApplicants: a.minApplicants, maxApplications: a.maxApplications,
        applyDeadline: String(a.applyDeadline), scoreCommitWindow: String(a.scoreCommitWindow),
        reviewDeadline: String(a.reviewDeadline), revealWindow: String(a.revealWindow),
        metaHash: a.metaHash, panelKemHash: a.panelKemHash, employerKemHash: a.employerKemHash,
        panelPkHash: a.panelPkHash, employerPkHash: a.employerPkHash, panelMultisig: a.panelMultisig,
        createdBlock: Number(a.atBlock), meta: a.meta,
        applications: [], scoreCommits: [], scoreReveals: [], shortlist: null, releases: [], acks: [], expired: false,
      };
      break;
    }
    case "ApplicationSubmitted": {
      const job = ledger.jobs[String(a.jobId)];
      if (!job) break;
      if (hashBytes(a.skillsEnvelope) !== a.skillsHash) throw new Error(`skills hash mismatch appId ${a.appId}`);
      if (hashBytes(a.identityCt) !== a.identityHash) throw new Error(`identity hash mismatch appId ${a.appId}`);
      job.applications.push({
        appId: a.appId, applicant: a.applicant, skillsHash: a.skillsHash, identityHash: a.identityHash,
        kCommit: a.kCommit, appliedBlock: Number(a.atBlock), txHash: e.transactionHash, status: "Applied",
      });
      const dir = join(out, "ciphertexts", String(a.jobId));
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${a.appId}.json`), bigJson({ appId: a.appId, skillsEnvelope: a.skillsEnvelope, identityCt: a.identityCt }) + "\n");
      break;
    }
    case "ApplicationWithdrawn": {
      const job = ledger.jobs[String(a.jobId)];
      const app = job?.applications.find((x) => x.appId === a.appId);
      if (app) app.status = "Withdrawn";
      break;
    }
    case "ScoresCommitted": {
      ledger.jobs[String(a.jobId)]?.scoreCommits.push({ memberIdx: a.memberIdx, member: a.member, commitHash: a.commitHash, block: Number(a.atBlock), txHash: e.transactionHash });
      break;
    }
    case "ScoresRevealed": {
      const job = ledger.jobs[String(a.jobId)];
      if (!job) break;
      if (hashBytes(a.doc) !== a.docHash) throw new Error(`score doc hash mismatch job ${a.jobId} member ${a.memberIdx}`);
      job.scoreReveals.push({ memberIdx: a.memberIdx, member: a.member, docHash: a.docHash, block: Number(a.atBlock), txHash: e.transactionHash, doc: a.doc });
      break;
    }
    case "ShortlistCommitted": {
      const job = ledger.jobs[String(a.jobId)];
      if (!job) break;
      job.shortlist = { shortlistHash: a.shortlistHash, appIds: a.appIds, scoresRoot: a.scoresRoot, signerIdx: a.signerIdx, block: Number(a.atBlock), revealDeadline: String(a.revealDeadline), txHash: e.transactionHash };
      for (const id of a.appIds) {
        const app = job.applications.find((x) => x.appId === id);
        if (app) app.status = "Shortlisted";
      }
      break;
    }
    case "KeyReleased": {
      const job = ledger.jobs[String(a.jobId)];
      if (!job) break;
      job.releases.push({ appId: a.appId, envHash: a.envHash, block: Number(a.atBlock), txHash: e.transactionHash, envelope: a.envelope });
      const app = job.applications.find((x) => x.appId === a.appId);
      if (app) { app.status = "Released"; app.envHash = a.envHash; }
      const dir = join(out, "ciphertexts", String(a.jobId));
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${a.appId}.release.json`), bigJson({ appId: a.appId, envelope: a.envelope }) + "\n");
      break;
    }
    case "ReleaseAcked": {
      for (const job of Object.values(ledger.jobs)) {
        const app = job.applications.find((x) => x.appId === a.appId);
        if (app) { (job.acks ??= []).push({ appId: a.appId, signerIdx: a.signerIdx, ok: a.ok, block: Number(a.atBlock), txHash: e.transactionHash }); break; }
      }
      break;
    }
    case "JobExpired": {
      const job = ledger.jobs[String(a.jobId)];
      if (job) job.expired = true;
      break;
    }
    default:
      break;
  }
}

async function main() {
  const args = parseArgs();
  if (!CONTRACT) throw new Error("COLDREAD_ADDRESS not set");
  const from = args.from ?? DEPLOY_BLOCK;
  const out = args.out;
  mkdirSync(join(out, "ciphertexts"), { recursive: true });
  const ledger = loadLedger(out, from);
  const c = client();
  const latest = await c.getBlockNumber();
  let start = BigInt(ledger.lastBlock) + 1n;
  if (start < from) start = from;
  log("indexer", { contract: CONTRACT, from: start.toString(), to: latest.toString(), job: args.job ?? "all" });
  const CHUNK = 2000n;
  let cursor = start;
  let count = 0;
  while (cursor <= latest) {
    const to = cursor + CHUNK - 1n > latest ? latest : cursor + CHUNK - 1n;
    let logs;
    let delay = 400;
    for (let tries = 0; tries < 5; tries++) {
      try {
        logs = await c.getLogs({ address: CONTRACT, fromBlock: cursor, toBlock: to });
        break;
      } catch (err) {
        if (tries === 4) throw err;
        await sleep(delay);
        delay *= 2;
      }
    }
    const parsed = parseEventLogs({ abi: COLDREAD_ABI, logs, strict: false });
    for (const e of parsed) {
      if (args.job && String(e.args.jobId ?? "") !== args.job) continue;
      applyEvent(ledger, out, e);
      count++;
    }
    cursor = to + 1n;
  }
  ledger.lastBlock = latest.toString();
  ledger.generatedAt = new Date().toISOString();
  writeFileSync(join(out, "ledger.json"), bigJson(ledger, null, 2) + "\n");
  log("indexer-done", { events: count, lastBlock: latest.toString(), jobs: Object.keys(ledger.jobs).length });
}

main().catch((err) => { console.error(err); process.exit(1); });
