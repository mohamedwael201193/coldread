// live-stats: one read-only pass over every Coldread event on Diana, printed
// as the numbers the landing page shows. No key, no API, no cache.
// Usage: node tools/live-stats.mjs [--json]
// Each ML-DSA-87 count is the number of signatures the contract checked with
// the pqcVerify precompile (0x0A01) in a transaction that succeeded:
// createJob 1, submitApplication 1, withdraw 1, commitScores 1,
// commitShortlist k, release 1, ackRelease 1. revealScores has none.
import { decodeEventLog } from "viem";
import { COLDREAD_ABI } from "./lib/abi.mjs";
import { client } from "./lib/chain.mjs";

const CONTRACT = process.env.COLDREAD_ADDRESS ?? "0x86910dcb5dcb22a2baf5ac4f2e672ba76d99c133";
const DEPLOY_BLOCK = BigInt(process.env.COLDREAD_DEPLOY_BLOCK ?? "10993242");
const STEP = 9000n;

export async function liveStats(pub = client()) {
  const head = await pub.getBlockNumber();
  const ranges = [];
  for (let s = DEPLOY_BLOCK; s <= head; s += STEP) ranges.push([s, s + STEP - 1n > head ? head : s + STEP - 1n]);
  const logs = [];
  for (let i = 0; i < ranges.length; i += 6) {
    const part = await Promise.all(
      ranges.slice(i, i + 6).map(([fromBlock, toBlock]) => pub.getLogs({ address: CONTRACT, fromBlock, toBlock })),
    );
    logs.push(...part.flat());
  }
  const ev = logs.map((l) => {
    try {
      return { ...decodeEventLog({ abi: COLDREAD_ABI, data: l.data, topics: l.topics }), block: l.blockNumber, tx: l.transactionHash };
    } catch {
      return null;
    }
  }).filter(Boolean);
  const by = (n) => ev.filter((e) => e.eventName === n);
  const panelSize = new Map(by("JobCreated").map((e) => [String(e.args.jobId), e.args.panel.length]));
  const appJob = new Map(by("ApplicationSubmitted").map((e) => [e.args.appId, String(e.args.jobId)]));
  const acks = by("ReleaseAcked");
  const employerAcks = acks.filter((e) => Number(e.args.signerIdx) === panelSize.get(appJob.get(e.args.appId)));
  const shortlists = by("ShortlistCommitted");
  const shortlistSigs = shortlists.reduce((a, e) => a + e.args.signerIdx.length, 0);
  const apps = by("ApplicationSubmitted");
  const sealedBytes = apps.reduce((a, e) => a + (e.args.skillsEnvelope.length - 2) / 2 + (e.args.identityCt.length - 2) / 2, 0);
  const released = by("KeyReleased");
  const wallets = new Set();
  for (const e of by("JobCreated")) { wallets.add(e.args.employer.toLowerCase()); e.args.panel.forEach((p) => wallets.add(p.toLowerCase())); }
  for (const e of apps) wallets.add(e.args.applicant.toLowerCase());
  const counts = {
    jobs: by("JobCreated").length,
    applications: apps.length,
    withdrawn: by("ApplicationWithdrawn").length,
    scoreCommits: by("ScoresCommitted").length,
    scoreReveals: by("ScoresRevealed").length,
    shortlists: shortlists.length,
    shortlistSignatures: shortlistSigs,
    keysReleased: released.length,
    namesOpenedByEmployer: employerAcks.filter((e) => e.args.ok).length,
    neverOpenable: apps.length - released.length,
    sealedBytesOnChain: sealedBytes,
    distinctAccounts: wallets.size,
  };
  counts.mldsaVerifiedOnChain =
    counts.jobs + counts.applications + counts.withdrawn + counts.scoreCommits + shortlistSigs + counts.keysReleased + acks.length;
  return { contract: CONTRACT, fromBlock: Number(DEPLOY_BLOCK), head: Number(head), readAt: new Date().toISOString(), events: ev.length, ...counts };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const t0 = Date.now();
  const s = await liveStats();
  if (process.argv.includes("--json")) console.log(JSON.stringify(s, null, 2));
  else {
    console.log(`Coldread ${s.contract} on Diana, blocks ${s.fromBlock}..${s.head} (${s.events} events, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    for (const [k, v] of Object.entries(s)) if (!["contract", "fromBlock", "head", "readAt", "events"].includes(k)) console.log(`  ${k.padEnd(24)} ${v}`);
  }
}
