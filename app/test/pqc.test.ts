// pqc tests: the ML-DSA-87 signing contract that the LAB apply flow depends
// on. The 32-byte seed from keyderive is NOT a signing key — `mldsa.keygen`
// derives the 4,896-byte secret key (and the 2,592-byte public key) from it.
// Signing with the raw seed throws; this test pins that so the apply flow
// can never silently regress to it (it did once — caught by e2e, 2026-11-29).
import { describe, expect, it } from 'vitest';
import { sha256 } from 'viem';
import { mldsa } from '@qorechain/pqc';
import { masterPqcSecret } from '../src/lib/keyderive';

const seedFromLabel = (label: string) =>
  new Uint8Array(Buffer.from(sha256(new TextEncoder().encode(label)).slice(2), 'hex'));

describe('mldsa keygen from seed', () => {
  it('derives a 4,896-byte secret key and a 2,592-byte public key', () => {
    const { publicKey, secretKey } = mldsa.keygen(seedFromLabel('coldread/test/v1'));
    expect(secretKey.length).toBe(4896);
    expect(publicKey.length).toBe(2592);
  });
  it('is deterministic per seed', () => {
    const a = mldsa.keygen(seedFromLabel('coldread/test/v1'));
    const b = mldsa.keygen(seedFromLabel('coldread/test/v1'));
    const c = mldsa.keygen(seedFromLabel('coldread/test/v2'));
    expect(a.secretKey).toEqual(b.secretKey);
    expect(a.publicKey).toEqual(b.publicKey);
    expect(a.secretKey).not.toEqual(c.secretKey);
  });
  it('the keyderive ML-DSA seed keygens to a usable signing key', () => {
    const master = new Uint8Array(32).fill(0x11);
    const seed = masterPqcSecret(master);
    expect(seed.length).toBe(32);
    const { secretKey, publicKey } = mldsa.keygen(seed);
    expect(secretKey.length).toBe(4896);
    expect(publicKey.length).toBe(2592);
  });
});

describe('mldsa sign / verify', () => {
  it('roundtrips and the signature is 4,627 bytes', () => {
    const { publicKey, secretKey } = mldsa.keygen(seedFromLabel('coldread/test/v1'));
    const msg = new TextEncoder().encode('coldread/shortlist/v1');
    const sig = mldsa.sign(secretKey, msg);
    expect(sig.length).toBe(4627);
    expect(mldsa.verify(publicKey, msg, sig)).toBe(true);
    expect(mldsa.verify(publicKey, new TextEncoder().encode('coldread/shortlist/v2'), sig)).toBe(false);
  });
  it('signing with the raw 32-byte seed throws', () => {
    const seed = seedFromLabel('coldread/test/v1');
    expect(() => mldsa.sign(seed, new TextEncoder().encode('x'))).toThrow(/4896 bytes/);
  });
});
