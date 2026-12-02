// QoreX as a Coldread signer.
//
// QoreX's signArbitrary signs the ML-DSA-87 half over
//   "qorechain-msg-v1|" + chainId + "|" + data
// (QoreSign message-v1). Coldread's contract verifies every action with
// pqcVerify over "qorechain-msg-v1|qorechain-diana|0x<digest>". So when the
// page hands QoreX the digest as lowercase 0x-hex text, the post-quantum half
// QoreX returns is exactly the signature the contract checks against the key
// QoreX registered for the account (pqcKeyStatus, possession proven). The
// page never holds a signing key; the chain does the verifying.
//
// Decryption keys are separate: QoreX has no QoreSeal screen yet, so the
// holder exports a seal-key file with tools/qorex-kit.mjs (derived from the
// same recovery phrase, QoreSeal index 0). That file opens envelopes and
// nothing else; it cannot sign or move funds.
import type { Hex } from 'viem';
import { COSMOS_CHAIN_ID } from './config';
import { connectQorex, qorexNative, useQorexNative, type QorexAccount } from './qorex';
import type { SealKeyPair } from './seal';

export type { QorexAccount };
export { connectQorex, qorexNative, useQorexNative };

const b64ToHex = (b64: string): Hex => {
  const bin = atob(b64);
  let out = '0x';
  for (let i = 0; i < bin.length; i++) out += bin.charCodeAt(i).toString(16).padStart(2, '0');
  return out as Hex;
};

/** Ask QoreX to sign a Coldread digest. Returns the 4,627-byte ML-DSA-87 signature as hex. */
export async function qorexSignDigest(qor: string, digest: Hex): Promise<Hex> {
  const native = qorexNative();
  if (!native) throw new Error('QoreX is not in this browser.');
  const data = digest.toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(data)) throw new Error('Not a 32-byte digest.');
  const s = await native.signArbitrary(COSMOS_CHAIN_ID, qor, data);
  if (s.signatureType !== 'ml-dsa-87-hybrid' || !s.pq?.signature) {
    throw new Error('QoreX returned no ML-DSA-87 signature. Send one transaction from QoreX first, so it registers your post-quantum key, then sign again.');
  }
  const sig = b64ToHex(s.pq.signature);
  if ((sig.length - 2) / 2 !== 4627) throw new Error(`Unexpected ML-DSA-87 signature length ${(sig.length - 2) / 2}.`);
  return sig;
}

export interface SealFile { address: string; evm: string; keys: SealKeyPair }

const hexBytes = (h: string): Uint8Array => {
  if (!/^[0-9a-fA-F]*$/.test(h) || h.length % 2) throw new Error('Bad hex in the seal-key file.');
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16);
  return out;
};

/** Parse a seal-key file written by `node tools/qorex-kit.mjs seal-file`. */
export function parseSealFile(text: string): SealFile {
  const j = JSON.parse(text) as Record<string, string | number>;
  if (j.kind !== 'coldread-seal-keys' || j.v !== 1) throw new Error('This is not a Coldread seal-key file.');
  if (j.chainId !== COSMOS_CHAIN_ID) throw new Error(`The seal-key file is for ${String(j.chainId)}, not ${COSMOS_CHAIN_ID}.`);
  const keys = {
    seed: hexBytes(String(j.seed)),
    mlkemPublicKey: hexBytes(String(j.mlkemPublicKey)),
    mlkemSecretKey: hexBytes(String(j.mlkemSecretKey)),
    x25519PublicKey: hexBytes(String(j.x25519PublicKey)),
    x25519SecretKey: hexBytes(String(j.x25519SecretKey)),
  } as SealKeyPair;
  return { address: String(j.address), evm: String(j.evm), keys };
}

/** sha256 of the ML-KEM public key, the form the contract pins (panelKemHash / employerKemHash). */
export async function kemHashOf(mlkemPublicKey: Uint8Array): Promise<Hex> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', mlkemPublicKey as unknown as BufferSource));
  return ('0x' + Array.from(d, (x) => x.toString(16).padStart(2, '0')).join('')) as Hex;
}
