// The in-tab proof check: an accepted ML-DSA-87 signature verifies over the
// exact pqcVerify message, one changed digit refuses, and an evidence file
// edited after download stops verifying.
import { describe, expect, it } from 'vitest';
import { mldsa } from '@qorechain/pqc';
import { bytesToHex, keccak256, type Hex } from 'viem';
import { pqMessage } from '../src/lib/digests';
import { tamper, verifyBundle, verifySig, type ProofBundle, type SigItem } from '../src/lib/proofCheck';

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
