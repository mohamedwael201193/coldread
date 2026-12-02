// Sealing (plan §2.4, §8.8): QoreSeal hybrid (ML-KEM-1024 + X25519) with
// verified recipient cards. Every function takes chainId "qorechain-diana",
// the purpose strings and AADs of plan §2, and refuses on any card or
// KEM-hash mismatch. Sealing never registers a key and never touches the
// chain — the app only verifies keys.
//
// NOTE on the KEM-registration grep (plan §8.1; see lib/inbox.ts): this file imports only
// { seal, open, deriveSealKeys, verifyRecipientCard, envelopeSize,
// parseEnvelope } from '@qorechain/qoreseal' and { fetchKemKey,
// fetchMlkemPublicKey } from '@qorechain/qoreseal/network'. It never
// imports the KEM-registration message builders. Whether the built bundle
// contains those strings is checked by test/kemGrep.test.ts.
import {
  deriveSealKeys,
  envelopeSize,
  open,
  parseEnvelope,
  seal,
  verifyRecipientCard,
  type RecipientCard,
  type SealKeyPair,
  type SealMode,
  type SealRecipient,
} from '@qorechain/qoreseal';
import { fetchKemKey, fetchMlkemPublicKey } from '@qorechain/qoreseal/network';
import { sha256, type Hex } from 'viem';
import { COSMOS_CHAIN_ID, COSMOS_REST } from './config';
import { bytesToHex } from './identity';

export type { RecipientCard, SealKeyPair, SealMode, SealRecipient };

export const CHAIN_ID_STR = COSMOS_CHAIN_ID;
export const SKILLS_PURPOSE = 'coldread-skills-v1';
export const KEY_PURPOSE = 'coldread-key-v1';

export const skillsAad = (jobId: bigint, appId: Hex): Uint8Array =>
  new TextEncoder().encode(`coldread/skills/v1|${jobId.toString()}|${appId}`);
export const keyAad = (appId: Hex): Uint8Array =>
  new TextEncoder().encode(`coldread/key/v1|${appId}`);

export interface JobSealCtx {
  jobId: bigint;
  appId: Hex;
  /** Verified recipients (panel members, in panel order). */
  recipients: SealRecipient[];
  sealMode: SealMode;
}

export const envelopeSizeFor = (mode: SealMode, recipients: number, plaintextLength: number): number =>
  envelopeSize({ mode, recipients, plaintextLength });

/** Seal skills plaintext to the whole panel. Refuses when the recipient list is empty. */
export function sealSkills(ctx: JobSealCtx, plaintext: Uint8Array): Uint8Array {
  if (ctx.recipients.length === 0) throw new Error('Refusing to seal: no verified recipients.');
  return seal({
    chainId: CHAIN_ID_STR,
    purpose: SKILLS_PURPOSE,
    recipients: ctx.recipients,
    plaintext,
    aad: skillsAad(ctx.jobId, ctx.appId),
    mode: ctx.sealMode,
  });
}

/** Open a skills envelope with the reviewer's own seal keys. */
export function openSkills(keys: SealKeyPair, envelope: Uint8Array, jobId: bigint, appId: Hex): Uint8Array {
  return open({ chainId: CHAIN_ID_STR, purpose: SKILLS_PURPOSE, envelope, keys, aad: skillsAad(jobId, appId) });
}

/** Seal K (32 bytes) to all panel members + the employer (n+1 recipients). */
export function sealKey(ctx: JobSealCtx & { employer: SealRecipient }, K: Uint8Array): Uint8Array {
  if (K.length !== 32) throw new Error('K must be 32 bytes.');
  const recipients = [...ctx.recipients, ctx.employer];
  return seal({
    chainId: CHAIN_ID_STR,
    purpose: KEY_PURPOSE,
    recipients,
    plaintext: K,
    aad: keyAad(ctx.appId),
    mode: ctx.sealMode,
  });
}

/** Open a released-K envelope with the opener's own seal keys. */
export function openKey(keys: SealKeyPair, envelope: Uint8Array, appId: Hex): Uint8Array {
  return open({ chainId: CHAIN_ID_STR, purpose: KEY_PURPOSE, envelope, keys, aad: keyAad(appId) });
}

/** Seal keys for one mnemonic (reviewer / employer key load). */
export const sealKeysFromMnemonic = (mnemonic: string, index = 0): SealKeyPair =>
  deriveSealKeys({ mnemonic, index });

/** The recipient (public half) of a key pair. */
export const recipientOfKeys = (keys: SealKeyPair): SealRecipient => ({
  mlkemPublicKey: keys.mlkemPublicKey,
  x25519PublicKey: keys.x25519PublicKey,
});

/** Parse an envelope header without decrypting (sizes, mode, recipient count). */
export const inspectEnvelope = (envelope: Uint8Array) => {
  const p = parseEnvelope(envelope);
  return { version: p.version, mode: p.mode, recipients: p.entries.length, saltBytes: p.salt.length };
};

// ---- Recipient cards ----

/** The meta pins a bare 64-hex sha256; viem's sha256() returns 0x-prefixed hex. Compare them without the prefix. */
export const cardMatchesPin = (bytes: Uint8Array, pin: string): boolean =>
  sha256(bytes).slice(2).toLowerCase() === pin.replace(/^0x/i, '').toLowerCase();

/** Fetch a recipient card JSON and check its sha256 against the pinned hash from meta. */
export async function fetchCard(address: string, expectedSha256: string): Promise<RecipientCard> {
  const url = `/cards/${address.toLowerCase()}.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Recipient card for ${address} is missing (HTTP ${res.status}).`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!cardMatchesPin(bytes, expectedSha256)) {
    throw new Error(`Recipient card for ${address} does not match the hash pinned in the job meta. Refusing to seal.`);
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as RecipientCard;
}

/** Read the account's registered ML-DSA-87 key from REST (/qorechain/pqc/v1/account/<addr>). */
export async function fetchPqPublicKey(address: string): Promise<Uint8Array> {
  const res = await fetch(`${COSMOS_REST}/qorechain/pqc/v1/account/${address}`);
  if (!res.ok) throw new Error(`PQ key lookup failed for ${address} (HTTP ${res.status}).`);
  return parsePqAccount(await res.json(), address);
}

/** Parse the real REST shape: { found, account: { public_key (base64), possession_proven, ... } }. */
export function parsePqAccount(j: unknown, address: string): Uint8Array {
  const a = (j as { account?: { public_key?: string; possession_proven?: boolean } } | null)?.account;
  if (!a?.public_key) throw new Error(`No ML-DSA-87 key registered for ${address}.`);
  const bin = atob(a.public_key);
  const key = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  if (key.length !== 2592) throw new Error(`The registered ML-DSA-87 key for ${address} is ${key.length} bytes, expected 2592.`);
  if (a.possession_proven !== true) throw new Error(`The ML-DSA-87 key for ${address} has no proven possession.`);
  return key;
}

/**
 * Verify one recipient card against the keys on chain and the KEM hash
 * pinned at job creation. Returns the hybrid recipient, or throws.
 * Any mismatch refuses to seal (fail closed).
 */
export async function verifyCard(
  card: RecipientCard,
  address: string,
  pinnedKemHash: Hex,
): Promise<SealRecipient> {
  const mlkemPublicKey = await fetchMlkemPublicKey({ rest: COSMOS_REST, address });
  const kemHash = sha256(mlkemPublicKey);
  if (kemHash.toLowerCase() !== pinnedKemHash.toLowerCase()) {
    throw new Error(`KEM key for ${address} does not match the hash pinned at job creation. Refusing to seal.`);
  }
  const pqPublicKey = await fetchPqPublicKey(address);
  return verifyRecipientCard({ card, chainId: CHAIN_ID_STR, address, pqPublicKey, mlkemPublicKey });
}

/**
 * The employer's inbox recipient (a job posted with an in-browser inbox key).
 * The ML-KEM-1024 key comes from the chain registry for the inbox address and
 * must hash to the pin in the signed job params; the X25519 key comes from the
 * job meta, whose keccak256 is metaHash, which the employer's QoreX signature
 * over D_CREATE covers and the contract checked with pqcVerify. Fails closed.
 */
export async function inboxRecipient(address: string, x25519Hex: string, pinnedKemHash: Hex): Promise<SealRecipient> {
  if (!/^[0-9a-fA-F]{64}$/.test(x25519Hex)) throw new Error('The job meta carries a malformed X25519 key for the employer inbox. Refusing to seal.');
  const mlkemPublicKey = await fetchMlkemPublicKey({ rest: COSMOS_REST, address });
  if (sha256(mlkemPublicKey).toLowerCase() !== pinnedKemHash.toLowerCase()) {
    throw new Error(`KEM key for the employer inbox ${address} does not match the hash pinned at job creation. Refusing to seal.`);
  }
  const x25519PublicKey = Uint8Array.from(x25519Hex.match(/../g)!.map((b) => parseInt(b, 16)));
  return { mlkemPublicKey, x25519PublicKey };
}

/** An employer pin from the meta: a recipient card (sha256) or an inbox key (x25519). */
export interface EmployerPin { address: string; sha256?: string; x25519?: string; kind?: string }

/** Resolve the employer's sealing recipient from its pin. */
export async function employerRecipient(pin: EmployerPin, pinnedKemHash: Hex): Promise<SealRecipient> {
  if (pin.x25519) return inboxRecipient(pin.address, pin.x25519, pinnedKemHash);
  if (!pin.sha256) throw new Error('The job meta pins neither a card nor an inbox key for the employer.');
  return verifyCard(await fetchCard(pin.address, pin.sha256), pin.address, pinnedKemHash);
}

/** Verify every panel member's card (and the employer's, when given). */
export async function verifyCards(
  job: {
    panel: string[];
    panelKemHash: Hex[];
    cards: { address: string; sha256: string }[];
    employer: string;
    employerKemHash: Hex;
    employerCard?: EmployerPin;
  },
  includeEmployer: boolean,
): Promise<{ panel: SealRecipient[]; employer?: SealRecipient }> {
  const panel: SealRecipient[] = [];
  for (let i = 0; i < job.panel.length; i++) {
    const addr = job.panel[i];
    const pin = job.cards.find((c) => c.address.toLowerCase() === addr.toLowerCase());
    if (!pin) throw new Error(`No recipient card pinned for panel member ${addr}.`);
    const card = await fetchCard(addr, pin.sha256);
    panel.push(await verifyCard(card, addr, job.panelKemHash[i]));
  }
  let employer: SealRecipient | undefined;
  if (includeEmployer) {
    if (!job.employerCard) throw new Error('No recipient card pinned for the employer.');
    employer = job.employerCard.x25519
      ? await inboxRecipient(job.employerCard.address, job.employerCard.x25519, job.employerKemHash)
      : await verifyCard(await fetchCard(job.employer, job.employerCard.sha256 ?? ''), job.employer, job.employerKemHash);
  }
  return { panel, employer };
}

/** KEM registry read-back (used by the panel setup checker). */
export const fetchKemKeyStatus = (address: string) => fetchKemKey({ rest: COSMOS_REST, address });

export const hexSha256 = (b: Uint8Array): Hex => sha256(b);
export { bytesToHex };
