import { describe, expect, it } from 'vitest';
import { mldsa } from '@qorechain/pqc';
import { deriveFromMaster, signDigest } from '../src/lib/recipient';
import { keyMaterial } from '../src/lib/keyderive';
import { pqMessage } from '../src/lib/digests';
import type { Hex } from 'viem';

const MASTER = new Uint8Array(32).map((_, i) => i + 7);
const DIGEST = ('0x' + 'ab'.repeat(32)) as Hex;

describe('apply signing key', () => {
  it('the registered account key verifies a signDigest signature', async () => {
    const acct = await deriveFromMaster(MASTER);
    const sig = await signDigest(acct.pqc.secretKey, DIGEST);
    const raw = Uint8Array.from(Buffer.from(sig.slice(2), 'hex'));
    expect(mldsa.verify(acct.pqc.publicKey, pqMessage(DIGEST), raw)).toBe(true);
  });
  it('a key from mldsa.keygen(pqcSecret) is not the registered key and does not verify', async () => {
    const acct = await deriveFromMaster(MASTER);
    const { pqcSecret } = keyMaterial(MASTER, 0n);
    const other = mldsa.keygen(pqcSecret);
    const sig = mldsa.sign(other.secretKey, pqMessage(DIGEST));
    expect(mldsa.verify(acct.pqc.publicKey, pqMessage(DIGEST), sig)).toBe(false);
  });
});
