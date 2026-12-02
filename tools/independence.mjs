// independence: on-chain signals for employer + panel independence.
// Usage: node tools/independence.mjs --job <id> [--check-volunteer <qor1>]
// Writes evidence/independence-<job>.json (one file per job). Each signal is tagged ON_CHAIN or
// DECLARED. Output includes the plain sentence:
// "These are signals, not proof that each seat is a distinct human."
// A role funded by a project address (ops/team-accounts.json) is flagged
// NOT independent (negative control: a deliberately builder-funded lab
// reviewer must come out NOT independent).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { REST_URL, restGet, fetchWithBackoff, log } from "./lib/chain.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..");

function parseArgs() {
  const args = { job: null, volunteer: null };
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === "--job") args.job = process.argv[++i];
    else if (process.argv[i] === "--check-volunteer") args.volunteer = process.argv[++i];
  }
  return args;
}

function loadTeam() {
  const p = join(repo, "ops", "team-accounts.json");
  if (!existsSync(p)) return [];
  const data = JSON.parse(readFileSync(p, "utf8"));
  return (data.accounts ?? []).map((a) => a.qor1.toLowerCase());
}

async function fundingSources(qor1) {
  // Incoming bank transfers, paginated (REST tx search).
  const sources = new Map();
  let page = 1;
  for (;;) {
    const q = encodeURIComponent(`transfer.recipient='${qor1}'`);
    const res = await fetchWithBackoff(`${REST_URL}/cosmos/tx/v1beta1/txs?query=${q}&page=${page}&limit=50`);
    if (!res.ok) break;
    const data = await res.json();
    for (const tx of data.tx_responses ?? []) {
      const sender = tx.tx?.body?.messages?.[0]?.from_address ?? "unknown";
      sources.set(sender, (sources.get(sender) ?? 0) + 1);
    }
    const total = Number(data.pagination?.total ?? 0);
    if (page * 50 >= total || (data.tx_responses ?? []).length === 0) break;
    page++;
    if (page > 20) break; // safety cap
  }
  return [...sources.entries()].map(([sender, count]) => ({ sender, count }));
}

async function kemInfo(qor1) {
  try {
    // Plain REST read of the KEM registry (no SDK import: works on Node 20).
    const res = await fetch(`${REST_URL.replace(/\/+$/, "")}/qorechain/pqc/v1/kem/${encodeURIComponent(qor1)}`);
    const body = res.ok ? await res.json() : null;
    const h = body?.key?.registered_height;
    return { registered: Boolean(body?.found), height: h ? String(h) : null };
  } catch {
    return { registered: false, height: null };
  }
}

async function pqInfo(qor1) {
  try {
    const acc = await restGet(`/qorechain/pqc/v1/account/${qor1}`);
    const a = acc?.account ?? acc;
    return { registered: Boolean(a?.publicKey ?? a?.public_key), height: a?.createdAtHeight ?? a?.created_at_height ?? null, possessionProven: Boolean(a?.possessionProven ?? a?.possession_proven) };
  } catch {
    return { registered: false, height: null, possessionProven: false };
  }
}

async function roleSignals(role, qor1, job, team) {
  const kem = await kemInfo(qor1);
  const pq = await pqInfo(qor1);
  const funding = await fundingSources(qor1);
  const teamFunded = funding.some((f) => team.includes(String(f.sender).toLowerCase()));
  const teamOperated = team.includes(qor1.toLowerCase());
  const kemBeforeJob = kem.height !== null && job ? BigInt(kem.height) < BigInt(job.createdBlock) : null;
  return {
    role,
    address: qor1,
    signals: [
      { kind: "ON_CHAIN", name: "pqKeyRegistered", value: pq.registered, height: pq.height },
      { kind: "ON_CHAIN", name: "possessionProven", value: pq.possessionProven },
      { kind: "ON_CHAIN", name: "kemKeyRegistered", value: kem.registered, height: kem.height },
      { kind: "ON_CHAIN", name: "kemRegisteredBeforeJob", value: kemBeforeJob },
      { kind: "ON_CHAIN", name: "fundingSources", value: funding },
      { kind: "ON_CHAIN", name: "fundedByTeam", value: teamFunded },
      { kind: "DECLARED", name: "operatedByTeam", value: teamOperated },
    ],
    operatedBy: teamOperated ? "Coldread builder" : "not a listed project account",
    independentFunding: !teamFunded,
    kemBeforeJob,
  };
}

async function main() {
  const args = parseArgs();
  const team = loadTeam();
  if (args.volunteer) {
    const sig = await roleSignals("volunteer", args.volunteer, null, team);
    console.log(JSON.stringify(sig, null, 2));
    console.log("These are signals, not proof that each seat is a distinct human.");
    return;
  }
  if (!args.job) throw new Error("--job <id> or --check-volunteer <qor1> required");
  // Run tools/indexer.mjs first so evidence/ledger.json is current.
  const ledger = JSON.parse(readFileSync(join(repo, "evidence", "ledger.json"), "utf8"));
  const job = ledger.jobs?.[args.job];
  if (!job) throw new Error(`job ${args.job} not in evidence/ledger.json — run tools/indexer.mjs first`);
  const roles = [{ role: "employer", address: job.employer }];
  job.panel.forEach((addr, i) => roles.push({ role: `panel-${i}`, address: addr }));
  const out = { jobId: args.job, generatedAt: new Date().toISOString(), roles: [] };
  for (const r of roles) {
    // Panel/employer addresses are 0x; REST needs qor1. Convert via bech32.
    const { bech32 } = await import("@scure/base");
    const { hexToBytes } = await import("viem");
    const qor1 = bech32.encode("qor", bech32.toWords(hexToBytes(r.address)), 1023);
    out.roles.push(await roleSignals(r.role, qor1, job, team));
  }
  // Pairwise checks: shared funder between roles.
  const funders = new Map();
  for (const role of out.roles) {
    const f = role.signals.find((s) => s.name === "fundingSources").value;
    for (const src of f) {
      funders.set(src.sender, [...(funders.get(src.sender) ?? []), role.role]);
    }
  }
  out.sharedFunders = [...funders.entries()].filter(([, roles]) => roles.length > 1).map(([sender, roles]) => ({ sender, roles }));
  out.sentence = "These are signals, not proof that each seat is a distinct human.";
  const apps = job.applications ?? [];
  out.applicants = { count: apps.length, operatedBy: "DECLARED: every applicant so far was made by the Coldread builder or by a reviewer testing for it (the application whose name field reads 'Independent Judge Test' on job 20 is one of those test entries)" };
  const teamRoles = out.roles.filter((r) => r.signals.find((x) => x.name === "operatedByTeam").value).map((r) => r.role);
  const otherRoles = out.roles.filter((r) => !teamRoles.includes(r.role)).map((r) => r.role);
  out.teamRoles = teamRoles;
  out.nonTeamRoles = otherRoles;
  out.summary = otherRoles.length === 0
    ? "Not independent: the employer and all panel seats are wallets the Coldread builder holds, and no outside person has taken part yet. The contract enforces the rules the same way for anyone; this file only says who held the keys on this job."
    : `Mixed: ${teamRoles.length ? `${teamRoles.join(", ")} ${teamRoles.length === 1 ? "is a" : "are"} listed Coldread account${teamRoles.length === 1 ? "" : "s"}` : "no role is a listed Coldread account"}; ${otherRoles.join(", ")} ${otherRoles.length === 1 ? "is not a listed project account" : "are not listed team accounts"}. See each role's funding signals: a wallet the builder funded is not independent funding.`;
  const outFile = join(repo, "evidence", `independence-${args.job}.json`);
  writeFileSync(outFile, JSON.stringify(out, null, 2) + "\n");
  log("independence", { job: args.job, roles: out.roles.length, sharedFunders: out.sharedFunders.length });
  for (const role of out.roles) {
    console.log(`${role.role} ${role.address}: operatedBy=${role.operatedBy} independentFunding=${role.independentFunding} kemBeforeJob=${role.kemBeforeJob}`);
  }
  console.log(out.summary);
}

main().catch((err) => { console.error(err); process.exit(1); });
