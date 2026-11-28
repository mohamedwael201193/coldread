// Identity encryption (plan §2.5 step 4): AES-256-GCM under K, held only by
// the candidate. identityCt = nonce(12) || ciphertext || tag(16).
// AAD = utf8("coldread/id/v1|9800|"+contractLowercase+"|"+jobId+"|"+applicantLowercase).
// Tampering with any byte, the AAD, or the key fails decryption — never
// silently. WebCrypto only; no dependency.
import type { Address, Hex } from 'viem';

export const identityAad = (contract: Address, jobId: bigint, applicant: Address): Uint8Array =>
  new TextEncoder().encode(
    `coldread/id/v1|9800|${contract.toLowerCase()}|${jobId.toString()}|${applicant.toLowerCase()}`,
  );

const subtle = () => globalThis.crypto.subtle;

async function importKey(K: Uint8Array): Promise<CryptoKey> {
  if (K.length !== 32) throw new Error('K must be 32 bytes.');
  return subtle().importKey('raw', K as unknown as BufferSource, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

/** Encrypt identity plaintext. Returns nonce(12) || ct || tag(16). */
export async function encryptIdentity(
  K: Uint8Array,
  contract: Address,
  jobId: bigint,
  applicant: Address,
  plaintext: Uint8Array,
): Promise<Uint8Array> {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const key = await importKey(K);
  const ct = new Uint8Array(
    await subtle().encrypt(
      { name: 'AES-GCM', iv: nonce as unknown as BufferSource, additionalData: identityAad(contract, jobId, applicant) as unknown as BufferSource },
      key,
      plaintext as unknown as BufferSource,
    ),
  );
  const out = new Uint8Array(12 + ct.length);
  out.set(nonce, 0);
  out.set(ct, 12);
  return out;
}

/** Decrypt identityCt. Throws on any tamper, wrong key, or wrong AAD. */
export async function decryptIdentity(
  K: Uint8Array,
  contract: Address,
  jobId: bigint,
  applicant: Address,
  identityCt: Uint8Array,
): Promise<Uint8Array> {
  if (identityCt.length < 12 + 16) throw new Error('Identity ciphertext too short.');
  const nonce = identityCt.slice(0, 12);
  const ct = identityCt.slice(12);
  const key = await importKey(K);
  return new Uint8Array(
    await subtle().decrypt(
      { name: 'AES-GCM', iv: nonce as unknown as BufferSource, additionalData: identityAad(contract, jobId, applicant) as unknown as BufferSource },
      key,
      ct as unknown as BufferSource,
    ),
  );
}

export const bytesToHex = (b: Uint8Array): Hex =>
  `0x${Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')}` as Hex;
export const hexToBytes = (h: Hex): Uint8Array =>
  Uint8Array.from((h.slice(2).match(/../g) ?? []).map((x) => parseInt(x, 16)));
