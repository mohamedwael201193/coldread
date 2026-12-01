// qorex-kit: give a QoreX wallet the two things QoreX has no button for yet,
// from the same recovery phrase, on the holder's own machine.
//
//   status       --phrase-file <f>              address, PQ key (registered, possession), KEM key, card
//   register-kem --phrase-file <f>              MsgRegisterKEMKey, hybrid-signed (secp256k1 + ML-DSA-87)
//   card         --phrase-file <f> [--out <f>]  QoreSeal recipient card, signed with the wallet's keys
//   seal-file    --phrase-file <f> --out <f>    the QoreSeal decryption keys only (no signing key), for the
//                                               Coldread reviewer / employer page
//
// Why a CLI: QoreX refuses MsgRegisterKEMKey from a website ("managed by the
// wallet itself") and has no QoreSeal screen yet (fest FAQ: "There is no wallet
// button for this yet"). QoreSeal's own wallet pattern derives the seal keys
// from the account mnemonic at index 0; this kit does exactly that, and derives
// the account keys the way QoreX does (BIP-44 secp256k1 + the canonical
// ML-DSA-87 key "qorechain:pqc:v1|address|mnemonic"), then checks that the
// derived ML-DSA-87 key equals the one registered on chain before it signs
// anything. The phrase is read from a file and never printed or written.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deriveClassicalKey, deriveCanonicalPqKey, addressFromPublicKey } from "@qorechain/qoresign";
import { deriveSealKeys, signRecipientCard, verifyRecipientCard } from "@qorechain/qoreseal";
import { fetchMlkemPublicKey } from "@qorechain/qoreseal/network";
import { msg, qorechainRegistry, signAndBroadcastHybrid, fetchKemKey, fetchPqcStatus } from "@qorechain/sdk";
import { DirectSecp256k1Wallet } from "@cosmjs/proto-signing";
import { StargateClient } from "@cosmjs/stargate";
import { REST_URL, COMET_RPC } from "./lib/chain.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const CHAIN_ID = "qorechain-diana";
const arg = (n) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : null; };
const out = (o) => console.log(JSON.stringify(o, null, 2));

function wallet() {
  const f = arg("--phrase-file");
  if (!f) throw new Error("--phrase-file <file> is required (the 24 words, one line)");
  const mnemonic = readFileSync(f, "utf8").trim().split(/\s+/).join(" ");
  const classical = deriveClassicalKey({ mnemonic, type: "secp256k1", index: 0 });
  const address = addressFromPublicKey(classical.publicKey, "secp256k1");
  const pq = deriveCanonicalPqKey({ mnemonic, address: address.bech32 });
  const seal = deriveSealKeys({ mnemonic, index: 0 });
  return { cosmos: address.bech32, evm: address.hex, classical, pq, seal };
}

async function pqStatus(w) {
  const r = await fetch(`${REST_URL}/qorechain/pqc/v1/account/${w.cosmos}`).then((x) => x.json()).catch(() => ({}));
  const onChain = r?.account?.public_key ? Buffer.from(r.account.public_key, "base64") : null;
  return {
    registered: !!r?.found,
    possessionProven: r?.account?.possession_proven === true,
    derivedKeyMatchesChain: onChain ? onChain.equals(Buffer.from(w.pq.publicKey)) : false,
  };
}

async function requireWalletKey(w) {
  const s = await pqStatus(w);
  if (!s.registered) throw new Error("this account has no ML-DSA-87 key on chain yet: send one transaction from QoreX first (it registers the key), then run this again");
  if (!s.derivedKeyMatchesChain) throw new Error("the key derived from this phrase is not the key registered on chain for this account; nothing was signed");
  return s;
}

async function cmdStatus() {
  const w = wallet();
  const pq = await pqStatus(w);
  const kem = await fetchKemKey({ rest: REST_URL, address: w.cosmos }).catch(() => ({ found: false }));
  const kemMatch = kem.found && kem.key ? Buffer.from(kem.key.publicKey).equals(Buffer.from(w.seal.mlkemPublicKey)) : false;
  out({ cosmos: w.cosmos, evm: w.evm, pq, kem: { registered: !!kem.found, matchesThisPhrase: kemMatch } });
}

async function cmdRegisterKem() {
  const w = wallet();
  await requireWalletKey(w);
  const existing = await fetchKemKey({ rest: REST_URL, address: w.cosmos }).catch(() => ({ found: false }));
  if (existing.found && Buffer.from(existing.key.publicKey).equals(Buffer.from(w.seal.mlkemPublicKey))) {
    out({ status: "already-registered", cosmos: w.cosmos });
    return;
  }
  const signer = await DirectSecp256k1Wallet.fromKey(w.classical.privateKey, "qor");
  const acct = await fetch(`${REST_URL}/cosmos/auth/v1beta1/accounts/${w.cosmos}`).then((r) => r.json());
  const a = acct.account?.base_account ?? acct.account ?? {};
  const transport = await StargateClient.connect(COMET_RPC);
  try {
    const res = await signAndBroadcastHybrid({
      registry: qorechainRegistry(),
      signer,
      pqcKeypair: { publicKey: w.pq.publicKey, secretKey: w.pq.secretKey },
      messages: [msg.pqc.registerKemKey({ sender: w.cosmos, algorithmId: 2, publicKey: w.seal.mlkemPublicKey })],
      fee: { amount: [{ denom: "uqor", amount: "120000" }], gas: "800000" },
      memo: "Coldread: publish my ML-KEM-1024 key",
      chainId: CHAIN_ID,
      accountNumber: BigInt(a.account_number ?? 0),
      sequence: BigInt(a.sequence ?? 0),
      rest: REST_URL,
      transport,
    });
    const back = await fetchMlkemPublicKey({ rest: REST_URL, address: w.cosmos });
    out({ status: res.code === 0 ? "registered" : "failed", code: res.code, txHash: res.transactionHash, height: res.height, readBackMatches: Buffer.from(back).equals(Buffer.from(w.seal.mlkemPublicKey)) });
  } finally { transport.disconnect(); }
}

async function cmdCard() {
  const w = wallet();
  await requireWalletKey(w);
  const card = signRecipientCard({ chainId: CHAIN_ID, address: w.cosmos, keys: w.seal, classicalKey: w.classical, pqKey: { secretKey: w.pq.secretKey } });
  const mlkemPublicKey = await fetchMlkemPublicKey({ rest: REST_URL, address: w.cosmos });
  verifyRecipientCard({ card, chainId: CHAIN_ID, address: w.cosmos, pqPublicKey: w.pq.publicKey, mlkemPublicKey });
  const file = arg("--out") ?? join(here, "..", "app", "public", "cards", `${w.cosmos}.json`);
  mkdirSync(dirname(file), { recursive: true });
  const body = JSON.stringify(card, null, 2) + "\n";
  writeFileSync(file, body);
  out({ card: file, sha256: createHash("sha256").update(body).digest("hex"), verifiedAgainstChain: true });
}

async function cmdSealFile() {
  const w = wallet();
  const file = arg("--out");
  if (!file) throw new Error("--out <file> is required");
  const hex = (u) => Buffer.from(u).toString("hex");
  const body = {
    kind: "coldread-seal-keys", v: 1, chainId: CHAIN_ID, address: w.cosmos, evm: w.evm,
    note: "QoreSeal decryption keys only. They open envelopes sealed to this address; they cannot sign or move funds.",
    seed: hex(w.seal.seed), mlkemPublicKey: hex(w.seal.mlkemPublicKey), mlkemSecretKey: hex(w.seal.mlkemSecretKey),
    x25519PublicKey: hex(w.seal.x25519PublicKey), x25519SecretKey: hex(w.seal.x25519SecretKey),
  };
  writeFileSync(file, JSON.stringify(body) + "\n", { mode: 0o600 });
  out({ sealFile: file, address: w.cosmos });
}

const cmd = process.argv[2];
const table = { status: cmdStatus, "register-kem": cmdRegisterKem, card: cmdCard, "seal-file": cmdSealFile };
if (!table[cmd]) { console.error("usage: node tools/qorex-kit.mjs <status|register-kem|card|seal-file> --phrase-file <file>"); process.exit(2); }
await table[cmd]();
