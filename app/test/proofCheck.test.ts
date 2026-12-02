// The in-tab proof check: an accepted ML-DSA-87 signature verifies over the
// exact pqcVerify message, one changed digit refuses, and an evidence file
// edited after download stops verifying.
import { describe, expect, it } from 'vitest';
import { mldsa } from '@qorechain/pqc';
import { bytesToHex, keccak256, type Hex } from 'viem';
import { pqMessage } from '../src/lib/digests';
import { kemKeyDetail, tamper, verifyBundle, verifySig, type ProofBundle, type SigItem } from '../src/lib/proofCheck';

const seed = new Uint8Array(32).fill(7);
const kp = mldsa.keygen(seed);
const digest = keccak256(new TextEncoder().encode('coldread/test/proof-check'));
const sig = bytesToHex(mldsa.sign(kp.secretKey, pqMessage(digest)));
const pk = bytesToHex(kp.publicKey);
const item: SigItem = { tx: digest, block: 1, fn: 'commitScores', role: 'panel member 1', signer: '0x0000000000000000000000000000000000000001', digest, sig, pk, ok: true };

describe('proof check', () => {
  it('verifies an accepted signature and refuses a one-digit change', () => {
    expect(verifySig(pk, digest, sig)).toBe(true);
    const t = tamper(item);
    expect(t.digest).not.toBe(digest);
    expect(t.digest.length).toBe(digest.length);
    expect(t.ok).toBe(false);
  });
  it('an evidence file edited after download stops verifying', () => {
    const b: ProofBundle = { kind: 'coldread-proof-v1', jobId: '1', contract: '0x0000000000000000000000000000000000000002', chainId: 9800, atBlock: '1', checkedAt: '', message: '', checks: [], signatures: [item, { ...item, digest: (digest.slice(0, -1) + (digest.endsWith('a') ? 'b' : 'a')) as Hex }] };
    expect(verifyBundle(b)).toEqual({ total: 2, ok: 1 });
  });
});

describe('kem key detail', () => {
  it('keeps the passing wording when every key is readable and matches', () => {
    expect(kemKeyDetail(4, 4, 0, 2)).toBe('4 of 4 registered ML-KEM-1024 keys hash to the pins the applicants sealed to.');
    expect(kemKeyDetail(4, 4, 0, 0)).toBe('N/A: no application has sealed to these keys yet. The pins themselves are valid: 4 of 4 registered ML-KEM-1024 keys hash to the pins stored with the job.');
  });
  it('says unreadable keys were unreadable, not that they failed the pin', () => {
    expect(kemKeyDetail(0, 4, 4, 2)).toBe('0 of 4 registered ML-KEM-1024 keys hash to the pins the applicants sealed to. 4 keys were unreadable (the gateway did not return them).');
    expect(kemKeyDetail(3, 4, 1, 2)).toBe('3 of 4 registered ML-KEM-1024 keys hash to the pins the applicants sealed to. 1 key was unreadable (the gateway did not return it).');
  });
  it('names a pin mismatch separately from an unreadable key', () => {
    expect(kemKeyDetail(2, 4, 1, 2)).toBe('2 of 4 registered ML-KEM-1024 keys hash to the pins the applicants sealed to. 1 key was unreadable (the gateway did not return it). 1 key does not hash to its pin.');
  });
});
