// reviewer-kit: KEM registration for a kit-made account (tools/qorex-kit.mjs is the same path for a QoreX account).
// Every outside reviewer and employer runs this on their own machine.
//   init [--show] [--out <file>] [--passphrase <pass>]  generate 24-word mnemonic, derive keys
//   status [--secret <file>]                             balances, PQ/KEM status, byte-match, card
//   register-pq [--secret <file>]                        PoP registration (skipped if registered)
//   register-kem [--secret <file>]                       MsgRegisterKEMKey + triple read-back byte-match
//   card [--secret <file>] [--out <file>]                sign recipient card, print sha256
//   attest --job <id> --handle <name> [--secret <file>]  print attestation string + ML-DSA signature
//   sign-digest <hex32> --tag <t> [--secret <file>]      sign a protocol digest offline
//   export-seed [--secret <file>] [--out <file>]         re-encrypt the seed file
// Secrets are NEVER printed except the mnemonic with --show (once, terminal only).
// The builder uses init --out for LAB accounts only, never for a real outsider.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash, createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { generateMnemonic, mnemonicToSeedSync } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { keccak256, hexToBytes } from "viem";
import { mldsa } from "@qorechain/pqc";
import {
  deriveUnifiedAccount, fetchKemKey,
  EthNativeSigner, getNetwork, signProofOfPossession, buildRegisterPqcKeyMsg,
  msg, fetchPqcStatus,
} from "@qorechain/sdk";
import { StargateClient } from "@cosmjs/stargate";
import { signRecipientCard, deriveSealKeys } from "@qorechain/qoreseal";
import { fetchMlkemPublicKey } from "@qorechain/qoreseal/network";
import { classicalKeyFromPrivate } from "@qorechain/qoresign";
import { client, COMET_RPC, EVM_RPC, REST_URL, keyStatus, bigJson, log } from "./lib/chain.mjs";
import { pqMessage } from "./lib/digests.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..");
const CHAIN_ID = "qorechain-diana";

function parseArgs(argv) {
  const args = { _: [], secret: null, out: null, show: false, passphrase: process.env.COLDREAD_KIT_PASSPHRASE ?? null, job: null, handle: null, tag: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--secret") args.secret = argv[++i];
    else if (a === "--out") args.out = argv[++i];
    else if (a === "--show") args.show = true;
    else if (a === "--passphrase") args.passphrase = argv[++i];
    else if (a === "--job") args.job = argv[++i];
    else if (a === "--handle") args.handle = argv[++i];
    else if (a === "--tag") args.tag = argv[++i];
    else args._.push(a);
  }
  return args;
}

function defaultSecretFile() {
  return join(process.env.QORE_SECRET_DIR ?? join(process.env.HOME ?? "~", ".secrets", "coldread"), "reviewer.json");
}

function encryptSecret(plaintext, passphrase) {
  const salt = randomBytes(16);
  const key = scryptSync(passphrase, salt, 32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({ v: 1, salt: salt.toString("hex"), iv: iv.toString("hex"), tag: tag.toString("hex"), data: ct.toString("hex") });
}

function decryptSecret(file, passphrase) {
  const raw = JSON.parse(readFileSync(file, "utf8"));
  if (raw.v !== 1) throw new Error("unsupported secret file version");
  const key = scryptSync(passphrase, Buffer.from(raw.salt, "hex"), 32);
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(raw.iv, "hex"));
  decipher.setAuthTag(Buffer.from(raw.tag, "hex"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(raw.data, "hex")), decipher.final()]).toString("utf8"));
}

function loadSecret(args) {
  const file = args.secret ?? defaultSecretFile();
  if (!existsSync(file)) throw new Error(`secret file not found: ${file} (run: node tools/reviewer-kit.mjs init --out ${file})`);
  if (!args.passphrase) throw new Error("--passphrase is required to open the secret file");
  return decryptSecret(file, args.passphrase);
}

function saveSecret(args, secret) {
  const file = args.out ?? defaultSecretFile();
  if (!args.passphrase) throw new Error("--passphrase is required to write the secret file");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, encryptSecret(JSON.stringify(secret), args.passphrase) + "\n", { mode: 0o600 });
  return file;
}

async function deriveAll(mnemonic) {
  const account = await deriveUnifiedAccount(mnemonic, 0);
  const seal = deriveSealKeys({ mnemonic, index: 0 });
  return { account, seal };
}

async function cmdInit(args) {
  const mnemonic = generateMnemonic(wordlist, 256);
  const { account, seal } = await deriveAll(mnemonic);
  const secret = {
    v: 1, mnemonic, evm: account.evm, cosmos: account.cosmos,
    secpKey: account.privateKey, pqcSeed: null,
    pqcPublicKey: `0x${Buffer.from(account.pqc.publicKey).toString("hex")}`,
    mlkemPublicKey: `0x${Buffer.from(seal.mlkemPublicKey).toString("hex")}`,
  };
  const file = saveSecret(args, secret);
  if (args.show) {
    console.log("WRITE THESE 24 WORDS DOWN ON PAPER — they are shown once and never again:");
    console.log(mnemonic);
  }
  log("reviewer-kit-init", { evm: account.evm, cosmos: account.cosmos, file });
  console.log(`Secret file written (0600) to ${file}. Fund the account from the Diana faucet: https://docs.qorechain.io/dashboard/faucet/`);
}

async function cmdStatus(args) {
  const secret = loadSecret(args);
  const { account, seal } = await deriveAll(secret.mnemonic);
  const c = client();
  const ks = await keyStatus(c, account.evm);
  const kem = await fetchKemKey({ rest: REST_URL, address: account.cosmos }).catch(() => ({ found: false }));
  const kemLocal = `0x${Buffer.from(seal.mlkemPublicKey).toString("hex")}`;
  const kemMatch = kem.found && kem.key ? `0x${Buffer.from(kem.key.publicKey).toString("hex")}`.toLowerCase() === kemLocal.toLowerCase() : false;
  const bal = await fetch(`${REST_URL}/cosmos/bank/v1beta1/balances/${account.cosmos}`).then((r) => r.json()).catch(() => null);
  const uqor = bal?.balances?.find((b) => b.denom === "uqor")?.amount ?? "0";
  const cardPath = join(repo, "app", "public", "cards", `${account.cosmos}.json`);
  console.log(JSON.stringify({
    evm: account.evm, cosmos: account.cosmos, balanceUqor: uqor,
    pq: { registered: ks.registered, algorithmId: ks.algorithmId, possessionProven: ks.possessionProven },
    kem: { registered: kem.found, byteMatchWithLocal: kemMatch },
    cardPresent: existsSync(cardPath),
  }, null, 2));
}

// Transactions are signed by the UNIFIED account (the same cosmos address the EVM
// address maps to). The plain directSigner hash160 address is a different, empty
// account, so signing with it fails with "account does not exist".
async function nativeTx(secret, messages, mode, { gas = "600000", fee = "100000" } = {}) {
  const { account } = await deriveAll(secret.mnemonic);
  const net = getNetwork("testnet");
  const r = await fetch(`${REST_URL}/cosmos/auth/v1beta1/accounts/${account.cosmos}`);
  const j = r.ok ? await r.json() : {};
  const a = j.account?.base_account ?? j.account ?? {};
  if (!r.ok) throw new Error(`account ${account.cosmos} does not exist on chain: fund it first (testnet faucet) and retry`);
  const signer = new EthNativeSigner(account, { signMode: mode, rest: REST_URL });
  const c = await StargateClient.connect(COMET_RPC);
  try {
    const res = await signer.signAndBroadcast(c, {
      chainId: net.chainId, accountNumber: BigInt(a.account_number ?? 0), sequence: BigInt(a.sequence ?? 0),
      fee: { amount: [{ denom: "uqor", amount: fee }], gas }, messages,
    });
    if (res.code !== 0) throw new Error(`tx failed (code ${res.code}) ${res.rawLog ?? ""}`.slice(0, 300));
    return res;
  } finally { c.disconnect(); }
}

async function cmdRegisterPq(args) {
  const secret = loadSecret(args);
  const { account } = await deriveAll(secret.mnemonic);
  const before = await fetchPqcStatus({ rest: REST_URL, address: account.cosmos });
  if (before.registered && before.possessionProven) {
    log("register-pq", { status: "already-registered", cosmos: account.cosmos });
    return;
  }
  const net = getNetwork("testnet");
  const pop = signProofOfPossession({ chainId: net.chainId, account: account.cosmos, keypair: account.pqc });
  const message = buildRegisterPqcKeyMsg(account.cosmos, {
    pqcKeypair: account.pqc,
    ecdsaPubkey: Uint8Array.from(Buffer.from(account.publicKey.slice(2), "hex")),
    proofOfPossession: pop,
  });
  const res = await nativeTx(secret, [message], "classical", { gas: "400000", fee: "60000" });
  log("register-pq", { status: "registered", txHash: res.transactionHash });
}

async function cmdRegisterKem(args) {
  // KEM registration lives only in the two CLI kits, never the app (CI-enforced).
  const secret = loadSecret(args);
  const { account, seal } = await deriveAll(secret.mnemonic);
  const existing = await fetchKemKey({ rest: REST_URL, address: account.cosmos }).catch(() => ({ found: false }));
  if (existing.found) {
    log("register-kem", { status: "already-registered", cosmos: account.cosmos });
  } else {
    const message = msg.pqc.registerKemKey({ sender: account.cosmos, algorithmId: 2, publicKey: seal.mlkemPublicKey });
    const res = await nativeTx(secret, [message], "hybrid");
    log("register-kem", { status: "broadcast", txHash: res.transactionHash });
  }
  // Triple read-back, byte-compare.
  const viaRest = await fetchKemKey({ rest: REST_URL, address: account.cosmos });
  const viaMlkem = await fetchMlkemPublicKey({ rest: REST_URL, address: account.cosmos });
  // qor_getKEMKey is a JSON-RPC method on the EVM host (qor_ namespace).
  const rpcRes = await fetch(EVM_RPC, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "qor_getKEMKey", params: [account.cosmos] }),
  }).then((r) => r.json()).catch(() => null);
  const local = Buffer.from(seal.mlkemPublicKey);
  const restKey = viaRest.found && viaRest.key ? Buffer.from(viaRest.key.publicKey) : null;
  const rpcHex = rpcRes?.result?.found ? rpcRes.result.public_key : null;
  const rpcKey = typeof rpcHex === "string" && /^0x[0-9a-fA-F]+$/.test(rpcHex) ? Buffer.from(rpcHex.slice(2), "hex") : null;
  const match = {
    rest: restKey ? restKey.equals(local) : false,
    fetchMlkemPublicKey: Buffer.from(viaMlkem).equals(local),
    qor_getKEMKey: rpcKey ? rpcKey.equals(local) : false,
    bytes: local.length,
  };
  console.log(JSON.stringify({ kemByteMatch: match }, null, 2));
  if (!match.rest || !match.fetchMlkemPublicKey) throw new Error("KEM read-back byte mismatch");
}

async function cmdCard(args) {
  const secret = loadSecret(args);
  const { account, seal } = await deriveAll(secret.mnemonic);
  const classicalKey = classicalKeyFromPrivate(hexToBytes(account.privateKey), "eth_secp256k1");
  const card = signRecipientCard({
    chainId: CHAIN_ID,
    address: account.cosmos,
    keys: seal,
    classicalKey,
    pqKey: { secretKey: account.pqc.secretKey },
  });
  const out = args.out ?? join(repo, "app", "public", "cards", `${account.cosmos}.json`);
  mkdirSync(dirname(out), { recursive: true });
  // The pin is sha256 of the exact bytes served at /cards/<address>.json, so hash the file bytes.
  const body = JSON.stringify(card, null, 2) + "\n";
  writeFileSync(out, body);
  const sha = createHash("sha256").update(body).digest("hex");
  console.log(JSON.stringify({ card: out, sha256: sha }, null, 2));
}

async function cmdAttest(args) {
  if (!args.job || !args.handle) throw new Error("attest requires --job <id> --handle <name>");
  const secret = loadSecret(args);
  const { account } = await deriveAll(secret.mnemonic);
  const nonce = randomBytes(16).toString("hex");
  const text = `coldread-attest|v1|${account.cosmos}|${args.job}|${args.handle}|${nonce}`;
  const digest = keccak256(`0x${Buffer.from(text, "utf8").toString("hex")}`);
  const msgBytes = new TextEncoder().encode(`qorechain-msg-v1|${CHAIN_ID}|coldread-attest-v1:0x${digest.slice(2)}`);
  const sig = mldsa.sign(account.pqc.secretKey, msgBytes);
  console.log("Post this string AND the signature from your own public profile (GitHub gist, X, or a public Telegram message):");
  console.log(text);
  console.log(`0x${Buffer.from(sig).toString("hex")}`);
}

async function cmdSignDigest(args) {
  const hex = args._[1];
  if (!/^0x[0-9a-fA-F]{64}$/.test(hex ?? "")) throw new Error("sign-digest <hex32> requires a 32-byte hex digest");
  const secret = loadSecret(args);
  const { account } = await deriveAll(secret.mnemonic);
  const sig = mldsa.sign(account.pqc.secretKey, pqMessage(hex));
  console.log(`0x${Buffer.from(sig).toString("hex")}`);
}

async function cmdExportSeed(args) {
  const secret = loadSecret(args);
  const file = saveSecret({ ...args, out: args.out ?? args.secret ?? defaultSecretFile() }, secret);
  log("export-seed", { file, note: "re-encrypted; nothing sensitive printed" });
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  switch (cmd) {
    case "init": return cmdInit(args);
    case "status": return cmdStatus(args);
    case "register-pq": return cmdRegisterPq(args);
    case "register-kem": return cmdRegisterKem(args);
    case "card": return cmdCard(args);
    case "attest": return cmdAttest(args);
    case "sign-digest": return cmdSignDigest(args);
    case "export-seed": return cmdExportSeed(args);
    default:
      console.log("Usage: node tools/reviewer-kit.mjs <init|status|register-pq|register-kem|card|attest|sign-digest|export-seed> [options]");
      process.exit(1);
  }
}

main().catch((err) => { console.error(err.message); process.exit(1); });
