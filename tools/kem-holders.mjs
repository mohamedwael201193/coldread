// kem-holders: enumerate MsgRegisterKEMKey registrants via CometBFT tx_search.
// Usage: node tools/kem-holders.mjs [--out evidence/kem-holders.json]
// Throttled (shared rate limit). Excludes project addresses. Writes the pool size
// and per-address registration height + still-registered flag. It does NOT
// contact anyone and does not map addresses to people.
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { COMET_RPC, REST_URL, fetchWithBackoff, sleep, log } from "./lib/chain.mjs";
import { readFileSync, existsSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..");
const QUERY = encodeURIComponent("message.action='/qorechain.pqc.v1.MsgRegisterKEMKey'");

function loadTeam() {
  const p = join(repo, "ops", "team-accounts.json");
  if (!existsSync(p)) return new Set();
  const data = JSON.parse(readFileSync(p, "utf8"));
  return new Set((data.accounts ?? []).map((a) => String(a.qor1).toLowerCase()));
}

async function main() {
  const out = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : join(repo, "evidence", "kem-holders.json");
  const team = loadTeam();
  const holders = new Map(); // qor1 -> {registeredHeight}
  let page = 1;
  let total = null;
  for (;;) {
    const url = `${COMET_RPC}/tx_search?query=${QUERY}&page=${page}&per_page=100&order_by=asc`;
    const res = await fetchWithBackoff(url);
    if (!res.ok) throw new Error(`tx_search page ${page} -> ${res.status}`);
    const data = await res.json();
    total = Number(data.result?.total_count ?? 0);
    for (const tx of data.result?.txs ?? []) {
      const height = Number(tx.height);
      // Sender: first signer is in tx.auth_info.signer_infos — the REST tx
      // endpoint is authoritative; use the tx hash to read the sender.
      const hash = tx.hash;
      try {
        const r = await fetchWithBackoff(`${REST_URL}/cosmos/tx/v1beta1/txs/${hash}`);
        if (!r.ok) continue;
        const d = await r.json();
        const sender = d.tx?.body?.messages?.[0]?.sender;
        if (sender && !holders.has(sender)) holders.set(sender, { registeredHeight: height, txHash: hash });
      } catch {
        // skip one unreadable tx; the count is still recorded
      }
      await sleep(120);
    }
    log("kem-holders", { page, total, found: holders.size });
    if (page * 100 >= total || (data.result?.txs ?? []).length === 0) break;
    page++;
  }
  // Still-registered check (batched, throttled) + project-account exclusion.
  const list = [];
  for (const [address, info] of holders) {
    if (team.has(address.toLowerCase())) continue;
    let stillRegistered = null;
    try {
      const r = await fetchWithBackoff(`${REST_URL}/qorechain/pqc/v1/kem/${address}`);
      if (r.ok) {
        const d = await r.json();
        stillRegistered = Boolean(d?.key);
      }
    } catch { /* leave null */ }
    list.push({ address, registeredHeight: info.registeredHeight, txHash: info.txHash, stillRegistered });
    await sleep(120);
  }
  const payload = { generatedAt: new Date().toISOString(), totalRegistrations: total, holders: list.length, teamExcluded: holders.size - list.length, addresses: list };
  writeFileSync(out, JSON.stringify(payload, null, 2) + "\n");
  log("kem-holders-done", { total, holders: list.length });
}

main().catch((err) => { console.error(err); process.exit(1); });
