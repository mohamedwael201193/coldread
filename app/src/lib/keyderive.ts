// Browser key derivation for Coldread (plan §2.2). Pure functions (no SDK,
// no storage) so they can be unit-tested.
//
// One random 32-byte `master` per application. It never leaves the browser
// and never touches the chain.
//   secp256k1 key = sha256("coldread/key/v1/secp256k1" | master | counter)
//   ML-DSA secret = sha256("coldread/key/v1/mldsa87"   | master)
//   K             = HKDF-SHA256(ikm=master, salt="coldread/K/v1",
//                       info=jobId as 32-byte big-endian, L=32)
//   recovery      = BIP-39 24 words = entropyToMnemonic(master)
// Both leaves are one-way and domain-separated: neither reveals the master
// or the other leaf.
import { entropyToMnemonic, mnemonicToEntropy, validateMnemonic } from 'bip39';
import { sha256, type Hex } from 'viem';

export const SECP_TAG = 'coldread/key/v1/secp256k1';
export const MLDSA_TAG = 'coldread/key/v1/mldsa87';
export const K_SALT = 'coldread/K/v1';
const SECP_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const enc = new TextEncoder();

const toBytes = (hex: string) => Uint8Array.from(hex.match(/../g)!.map((b) => parseInt(b, 16)));
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const cat = (...parts: Uint8Array[]) => {
  const o = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) {
    o.set(p, i);
    i += p.length;
  }
  return o;
};
const h = (b: Uint8Array) => toBytes((sha256(b) as Hex).slice(2));

/** HMAC-SHA256 implemented over viem's sha256 so it stays pure and sync. */
export function hmacSha256(key: Uint8Array, msg: Uint8Array): Uint8Array {
  const block = 64;
  let k = key;
  if (k.length > block) k = h(k);
  if (k.length < block) k = cat(k, new Uint8Array(block - k.length));
  const oPad = new Uint8Array(block);
  const iPad = new Uint8Array(block);
  for (let i = 0; i < block; i++) {
    oPad[i] = k[i] ^ 0x5c;
    iPad[i] = k[i] ^ 0x36;
  }
  return h(cat(oPad, h(cat(iPad, msg))));
}

/** HKDF-SHA256 (RFC 5869), extract + expand, sync. */
export function hkdfSha256(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number): Uint8Array {
  const prk = hmacSha256(salt, ikm);
  const out = new Uint8Array(length);
  let t: Uint8Array = new Uint8Array(0);
  let done = 0;
  for (let counter = 1; done < length; counter++) {
    t = hmacSha256(prk, cat(t, info, Uint8Array.of(counter)));
    const n = Math.min(t.length, length - done);
    out.set(t.subarray(0, n), done);
    done += n;
  }
  return out;
}

/** A fresh 32-byte master (crypto.getRandomValues). */
export const newMaster = (random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))) =>
  random(32);

/** secp256k1 private key from the master (re-hashed with a counter in the ~2^-128 case that it is out of range). */
export function masterSecpKey(master: Uint8Array): Uint8Array {
  for (let c = 0; c < 256; c++) {
    const k = h(cat(enc.encode(SECP_TAG), master, Uint8Array.of(c)));
    const n = BigInt('0x' + toHex(k));
    if (n > 0n && n < SECP_N) return k;
  }
  throw new Error('unreachable: no valid secp256k1 key');
}

/** The 32-byte ML-DSA-87 SEED (passed to the SDK as `pqcSecret`, and to
 * `mldsa.keygen(seed)` to derive the 4,896-byte signing key). It is NOT
 * itself a signing key — `mldsa.sign` with the raw seed throws. */
export const masterPqcSecret = (master: Uint8Array) => h(cat(enc.encode(MLDSA_TAG), master));

/** The identity key K for one job: HKDF over the master, bound to the job id. */
export function masterK(master: Uint8Array, jobId: bigint): Uint8Array {
  const info = new Uint8Array(32);
  const view = new DataView(info.buffer);
  view.setBigUint64(24, jobId);
  return hkdfSha256(master, enc.encode(K_SALT), info, 32);
}

/** 24 BIP-39 recovery words for a master; `wordsToMaster` is the inverse. */
export const masterToWords = (master: Uint8Array) => entropyToMnemonic(Buffer.from(master));
export function wordsToMaster(words: string): Uint8Array {
  const w = words.trim().split(/\s+/).join(' ');
  if (!validateMnemonic(w)) throw new Error('Those are not valid recovery words.');
  const bytes = Buffer.from(mnemonicToEntropy(w), 'hex');
  const out = new Uint8Array(bytes.length);
  out.set(bytes);
  return out;
}

export const masterToHex = (master: Uint8Array) => toHex(master);
export const masterFromHex = (hex: string): Uint8Array => {
  const v = hex.trim().toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{64}$/.test(v)) throw new Error('A master is 64 hex characters.');
  return toBytes(v);
};

/** The two independent secrets the SDK needs, plus K, for one (master, job). */
export function keyMaterial(master: Uint8Array, jobId: bigint) {
  return { secp: masterSecpKey(master), pqcSecret: masterPqcSecret(master), K: masterK(master, jobId) };
}
