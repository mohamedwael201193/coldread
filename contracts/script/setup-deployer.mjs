// Generate the Coldread LAB deployer + lab panel + lab applicant accounts.
// Fresh random seeds (secp256k1 + ML-DSA-87) via @qorechain/sdk
// unifiedAccountFromSeed — never derived from any existing seed.
// Secrets go ONLY to COLDREAD_DEPLOYER_FILE (default
// ~/workspace/coldread-work/secrets/coldread-deployer.json, chmod 600,
// OUTSIDE the repo). Only public addresses are printed and recorded in
// ops/team-accounts.json (labelled LAB, so tools/independence.mjs treats
// them as team addresses, never as independent outsiders).
//   node script/setup-deployer.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { newAccountRecord, readAccounts, writeAccounts, SECRET_FILE, REPO_ROOT } from "./deploy-lib.mjs";

const log = (...a) => console.log(...a);

const existing = readAccounts();
if (existing?.deployer) {
  log("deployer already exists in", SECRET_FILE);
  log("  deployer EVM:   ", existing.deployer.evm);
  log("  deployer cosmos:", existing.deployer.cosmos);
  for (const p of existing.labPanel ?? [])
    log(`  panel ${p.role} EVM:    `, p.evm, " cosmos:", p.cosmos);
  for (const a of existing.labApplicants ?? []) log(`  applicant ${a.role} EVM:`, a.evm);
  log("NOT regenerated. Delete the file to start over (loses the keys).");
  process.exit(0);
}

const accounts = { deployer: null, labPanel: [], labApplicants: [] };

const d = await newAccountRecord("deployer");
accounts.deployer = d.record;
log("deployer EVM:   ", d.record.evm);
log("deployer cosmos:", d.record.cosmos);

for (let i = 1; i <= 3; i++) {
  const p = await newAccountRecord(`lab-panel-${i}`);
  accounts.labPanel.push(p.record);
  log(`panel ${i} EVM:    `, p.record.evm, " cosmos:", p.record.cosmos);
}
for (let i = 1; i <= 12; i++) {
  const a = await newAccountRecord(`lab-applicant-${i}`);
  accounts.labApplicants.push(a.record);
  log(`applicant ${i} EVM:`, a.record.evm);
}

writeAccounts(accounts);
log("secrets written to", SECRET_FILE, "(chmod 600, outside the repo)");

// Public registry: ops/team-accounts.json (independence.mjs reads `qor1`).
const teamPath = path.join(REPO_ROOT, "ops", "team-accounts.json");
const team = { accounts: [] };
for (const rec of [accounts.deployer, ...accounts.labPanel, ...accounts.labApplicants]) {
  team.accounts.push({ role: rec.role, label: "LAB", evm: rec.evm, qor1: rec.cosmos });
}
fs.mkdirSync(path.dirname(teamPath), { recursive: true });
fs.writeFileSync(teamPath, JSON.stringify(team, null, 2) + "\n");
log("public registry written to ops/team-accounts.json (", team.accounts.length, "LAB accounts)");

log("");
log("FUNDING NEEDED (one owner action, testnet QOR has no value):");
log("  1. Sign in at https://dashboard.qorechain.io/faucet");
log("  2. Paste the deployer cosmos address above, select Request Tokens");
log("     (100 QOR per claim, once per 24 h per account and per address).");
log("  3. Then run: node script/deploy.mjs");
log("  Deploy + LAB job need ~2 QOR; the 15 lab accounts need ~0.5 QOR each");
log("  for PQ-key registration, so one 100 QOR claim covers everything.");
