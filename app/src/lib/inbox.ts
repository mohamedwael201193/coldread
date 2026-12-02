// Employer inbox key, made in this browser. Deferred module (import() only).
//
// Why it exists: QoreX refuses MsgRegisterKEMKey from any website ("managed by
// the wallet itself") and has no screen for it yet, so a page cannot give the
// QoreX address an ML-KEM key. That refusal is right: a page that could replace
// your encryption key could redirect everything sealed to you. So this module
// never touches the wallet's key. It makes a separate inbox account in this
// tab, from 24 new words, and registers that account's own ML-DSA-87 key (with
// proof of possession) and ML-KEM-1024 key, each signed in this tab by the
// inbox account itself.
//
// QoreX stays the identity. It pays the inbox's fees (one MsgSend it shows you),
// it signs the job (D_CREATE covers metaHash, and the meta names the inbox
// address and its X25519 key; the KEM hash pin is in the signed params too),
// and it signs every ack. The contract checks those signatures on chain.
//
// This is the only file in app/src that may build a KEM registration
// (test/kemGrep.test.ts and CI enforce it), and it signs only for an account
// created from words made here, never for the connected wallet's address.
import { EthNativeSigner, getNetwork } from '@qorechain/sdk';
import { StargateClient } from '@cosmjs/stargate';
import { sha256, type Address, type Hex } from 'viem';
import { COSMOS_CHAIN_ID, COSMOS_REST, COSMOS_RPC } from './config';
import { masterToWords, newMaster } from './keyderive';
import { deriveFromMnemonic, keyStatus, registerKey, type RecipientAccount } from './recipient';
import { sealKeysFromMnemonic, fetchKemKeyStatus, type SealKeyPair } from './seal';
import { vaultGet, vaultSet } from './store';
import { qorexNative } from './qorex';

const INBOX_KEM_TYPE = '/qorechain.pqc.v1.MsgRegisterKEMKey';
const MSG_SEND_TYPE = '/cosmos.bank.v1beta1.MsgSend';
/** Covers both registrations (60,000 + 120,000 uQOR fees) with room to spare. */
export const INBOX_FUND_UQOR = 250_000n;
/** Fees still owed: 60,000 uQOR for the ML-DSA-87 registration (if not done) and 120,000 for the KEM one. */
export const inboxFeesNeeded = (pqDone: boolean): bigint => (pqDone ? 0n : 60_000n) + 120_000n;

export interface Inbox {
  words: string;
  qor: string;
  evm: Address;
  keys: SealKeyPair;
  acct: RecipientAccount;
}

export interface InboxPin { address: string; evm: string; x25519: string; kind: 'inbox' }

const hex = (u: Uint8Array) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('');
const enc = new TextEncoder();

// --- protobuf for the one message QoreX signs (MsgSend), by hand; no extra dependency ---
const varint = (n: number): number[] => { const o: number[] = []; while (n > 0x7f) { o.push((n & 0x7f) | 0x80); n >>>= 7; } o.push(n); return o; };
const field = (no: number, bytes: Uint8Array): number[] => [(no << 3) | 2, ...varint(bytes.length), ...bytes];
const u8 = (a: number[]) => Uint8Array.from(a);

/** cosmos.bank.v1beta1.MsgSend { from_address, to_address, amount: [{ denom: "uqor", amount }] } */
export function encodeMsgSend(from: string, to: string, uqor: bigint): { typeUrl: string; value: Uint8Array } {
  const coin = u8([...field(1, enc.encode('uqor')), ...field(2, enc.encode(uqor.toString()))]);
  return { typeUrl: MSG_SEND_TYPE, value: u8([...field(1, enc.encode(from)), ...field(2, enc.encode(to)), ...field(3, coin)]) };
}

/**
 * MsgRegisterKEMKey { sender, algorithm_id: 2 (ML-KEM-1024), public_key }, as the
 * object the SDK signer encodes with its registry (encodeAsAny), not raw bytes.
 */
export function inboxKemMsg(sender: string, mlkemPublicKey: Uint8Array): { typeUrl: string; value: { sender: string; algorithmId: number; publicKey: Uint8Array } } {
  if (!sender.startsWith('qor1')) throw new Error('The inbox sender must be a qor1 address.');
  if (mlkemPublicKey.length !== 1568) throw new Error('ML-KEM-1024 public key must be 1,568 bytes.');
  return { typeUrl: INBOX_KEM_TYPE, value: { sender, algorithmId: 2, publicKey: mlkemPublicKey } };
}

export const newInboxWords = (): string => masterToWords(newMaster());

export async function inboxFromWords(words: string): Promise<Inbox> {
  const clean = words.trim().split(/\s+/).join(' ');
  const acct = await deriveFromMnemonic(clean);
  return { words: clean, qor: acct.cosmos, evm: acct.evm as Address, keys: sealKeysFromMnemonic(clean, 0), acct };
}

export const inboxPin = (i: Inbox): InboxPin => ({ address: i.qor, evm: i.evm, x25519: hex(i.keys.x25519PublicKey), kind: 'inbox' });
export const inboxKemHash = (i: Inbox): Hex => sha256(i.keys.mlkemPublicKey);

const vaultKey = (walletQor: string) => `coldread:inbox:${walletQor}`;
export const saveInbox = (walletQor: string, i: Inbox) => vaultSet(vaultKey(walletQor), i.words);
export async function loadInbox(walletQor: string): Promise<Inbox | null> {
  const w = await vaultGet(vaultKey(walletQor));
  return w ? inboxFromWords(w) : null;
}

/** The decryption keys only, in the same format as tools/qorex-kit.mjs seal-file. */
export function sealFileOf(i: Inbox): string {
  return JSON.stringify({
    kind: 'coldread-seal-keys', v: 1, chainId: COSMOS_CHAIN_ID, address: i.qor, evm: i.evm,
    note: 'QoreSeal decryption keys only. They open envelopes sealed to this inbox; they cannot sign or move funds.',
    seed: hex(i.keys.seed), mlkemPublicKey: hex(i.keys.mlkemPublicKey), mlkemSecretKey: hex(i.keys.mlkemSecretKey),
    x25519PublicKey: hex(i.keys.x25519PublicKey), x25519SecretKey: hex(i.keys.x25519SecretKey),
  }) + '\n';
}

export async function balanceUqor(qor: string): Promise<bigint> {
  const r = await fetch(`${COSMOS_REST}/cosmos/bank/v1beta1/balances/${qor}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  const c = (r?.balances as { denom: string; amount: string }[] | undefined)?.find((b) => b.denom === 'uqor');
  return c ? BigInt(c.amount) : 0n;
}

/** QoreX sends the inbox its fee money. QoreX shows the transfer and the user approves it there. */
export async function fundFromQorex(walletQor: string, inboxQor: string, uqor = INBOX_FUND_UQOR): Promise<string> {
  const native = qorexNative() as unknown as { signAndBroadcast?: (a: unknown) => Promise<{ txHash?: string; code?: number }> } | undefined;
  if (!native?.signAndBroadcast) throw new Error('This QoreX version cannot send a transfer from a page.');
  const r = await native.signAndBroadcast({ chainId: COSMOS_CHAIN_ID, messages: [encodeMsgSend(walletQor, inboxQor, uqor)], memo: 'Coldread: fees for my inbox key' });
  if (!r?.txHash || (r.code ?? 0) !== 0) throw new Error(`The transfer failed${r?.code ? ` (code ${r.code})` : ''}.`);
  return r.txHash;
}

export const inboxPqRegistered = async (i: Inbox): Promise<boolean> => (await keyStatus(i.evm)).registered;

export type KemState = 'none' | 'this-key' | 'other-key';
export async function inboxKemState(i: Inbox): Promise<KemState> {
  const k = await fetchKemKeyStatus(i.qor).catch(() => null);
  if (!k?.registered || !k.publicKey) return 'none';
  return hex(k.publicKey) === hex(i.keys.mlkemPublicKey) ? 'this-key' : 'other-key';
}

async function seqOf(addr: string) {
  const r = await fetch(`${COSMOS_REST}/cosmos/auth/v1beta1/accounts/${addr}`);
  if (!r.ok) throw new Error(`REST account lookup failed (HTTP ${r.status})`);
  const j = (await r.json()) as { account?: { base_account?: { account_number?: string; sequence?: string }; account_number?: string; sequence?: string } };
  const a = j.account?.base_account ?? j.account ?? {};
  return { accountNumber: BigInt(a.account_number ?? 0), sequence: BigInt(a.sequence ?? 0) };
}

/** Register the inbox's ML-KEM-1024 key, hybrid-signed (secp256k1 + ML-DSA-87) by the inbox account. */
async function registerInboxKemTx(i: Inbox, walletQor: string): Promise<string> {
  if (i.qor.toLowerCase() === walletQor.toLowerCase()) throw new Error('Refusing: the inbox key is never the wallet address.');
  const net = getNetwork('testnet');
  if (net.chainId !== COSMOS_CHAIN_ID) throw new Error('testnet only');
  const messages = [inboxKemMsg(i.qor, i.keys.mlkemPublicKey)];
  const s = await seqOf(i.qor);
  const signer = new EthNativeSigner(i.acct, { signMode: 'hybrid', rest: COSMOS_REST });
  const params: Record<string, unknown> = {
    chainId: net.chainId, accountNumber: s.accountNumber, sequence: s.sequence,
    fee: { amount: [{ denom: 'uqor', amount: '120000' }], gas: '800000' }, messages,
    memo: 'Coldread: publish my inbox ML-KEM-1024 key',
  };
  params.signBytesVersion = await signer.resolveSignBytesVersion(net.chainId);
  const signed = signer.sign(params as never);
  const client = await StargateClient.connect(COSMOS_RPC);
  try {
    const res = await client.broadcastTx(signed.txRawBytes, 60_000, 1000);
    if (res.code !== 0) throw new Error(`KEM registration ${res.transactionHash} failed (code ${res.code}): ${res.rawLog}`);
    return res.transactionHash;
  } finally {
    client.disconnect();
  }
}

/** Register both inbox keys; skips any key already on chain. */
export async function registerInbox(i: Inbox, walletQor: string, onStep: (s: 'pq' | 'kem', tx?: string) => void): Promise<{ pqTx?: string; kemTx?: string }> {
  const out: { pqTx?: string; kemTx?: string } = {};
  const st = await keyStatus(i.evm);
  if (!st.registered) out.pqTx = await registerKey(i.acct);
  onStep('pq', out.pqTx);
  const kem = await inboxKemState(i);
  if (kem === 'other-key') throw new Error('This inbox address already has a different ML-KEM key. Make a new inbox key.');
  if (kem === 'none') {
    out.kemTx = await registerInboxKemTx(i, walletQor);
    for (let t = 0; t < 10 && (await inboxKemState(i)) !== 'this-key'; t++) await new Promise((r) => setTimeout(r, 2000));
    if ((await inboxKemState(i)) !== 'this-key') throw new Error('The KEM key was sent but does not read back yet. Try "Check again" in a minute.');
  }
  onStep('kem', out.kemTx);
  return out;
}
