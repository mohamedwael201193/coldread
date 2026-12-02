// setup-relayer: generate the RELAYER + FUNDER lab accounts, fund them from
// the Diana faucet (lab accounts claim the faucet themselves — see plan PR-12;
// this script only prints the addresses and the faucet URL, it never moves
// funds from any other wallet), register PoP, and write secrets to
// QORE_SECRET_DIR (git-ignored). Addresses are appended to ops/team-accounts.json.
// NEVER run this with the owner's main wallet seed; lab accounts only.
import { generateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { deriveUnifiedAccount, generatePqcKeypair, sha256 } from "@qorechain/sdk";
import { SECRET_DIR, log } from "./common.mjs";

function randomSeed32() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytes;
}

async function makeRole(role) {
  const mnemonic = generateMnemonic(wordlist, 256);
  const account = await deriveUnifiedAccount(mnemonic, 0);
  const pqcSeed = randomSeed32();
  const pqcKeypair = generatePqcKeypair(pqcSeed);
  const secret = {
    role,
    evm: account.evm,
    cosmos: account.cosmos,
    secpKey: account.privateKey,
    pqcSeed: `0x${Buffer.from(pqcSeed).toString("hex")}`,
    pqcPublicKey: `0x${Buffer.from(pqcKeypair.publicKey).toString("hex")}`,
    // The mnemonic is written ONLY to this git-ignored secret file, never printed.
    mnemonic,
  };
  mkdirSync(SECRET_DIR, { recursive: true });
  writeFileSync(join(SECRET_DIR, `${role}.json`), JSON.stringify(secret, null, 2) + "\n", { mode: 0o600 });
  return { role, evm: account.evm, cosmos: account.cosmos };
}

async function main() {
  const roles = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const wanted = roles.length ? roles : ["relayer", "funder"];
  const made = [];
  for (const role of wanted) {
    const info = await makeRole(role);
    made.push(info);
    log("setup-account", { role, evm: info.evm, cosmos: info.cosmos });
  }
  // Append addresses (only) to the project account registry.
  const registryPath = join(process.cwd(), "..", "ops", "team-accounts.json");
  let registry = { accounts: [] };
  if (existsSync(registryPath)) registry = JSON.parse(readFileSync(registryPath, "utf8"));
  for (const info of made) {
    if (!registry.accounts.some((a) => a.cosmos === info.cosmos)) {
      registry.accounts.push({ role: info.role, label: `LAB ${info.role}`, qor1: info.cosmos, evm: info.evm });
    }
  }
  mkdirSync(join(process.cwd(), "..", "ops"), { recursive: true });
  writeFileSync(registryPath, JSON.stringify(registry, null, 2) + "\n");
  console.log("Fund each lab account from the Diana faucet (100 QOR / 24h): https://docs.qorechain.io/dashboard/faucet/");
  console.log("Secrets written to the secret dir (0600). Never print or commit them.");
}

main().catch((err) => { console.error(err); process.exit(1); });
