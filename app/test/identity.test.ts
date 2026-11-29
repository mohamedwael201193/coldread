// identity tests (plan §2.5 step 4): AES-256-GCM under K with the plan AAD.
// Tampering with any byte, the AAD, or the key must fail decryption.
import { describe, expect, it } from 'vitest';
import type { Address } from 'viem';
import { decryptIdentity, encryptIdentity, identityAad } from '../src/lib/identity';

const CONTRACT = '0x0000000000000000000000000000000000000001' as Address;
const APPLICANT = '0x0000000000000000000000000000000000000003' as Address;
const K = new Uint8Array(32).fill(0x5a);
const PT = new TextEncoder().encode(JSON.stringify({ name: 'Test Person', id: 'EG-123' }));

describe('identityAad', () => {
  it('is the exact plan string', () => {
    expect(new TextDecoder().decode(identityAad(CONTRACT, 1n, APPLICANT))).toBe(
      'coldread/id/v1|9800|0x0000000000000000000000000000000000000001|1|0x0000000000000000000000000000000000000003',
    );
  });
  it('lowercases addresses and binds jobId', () => {
    const upper = '0x000000000000000000000000000000000000000A' as Address;
    expect(identityAad(CONTRACT, 2n, upper)).not.toEqual(identityAad(CONTRACT, 1n, upper));
  });
});

describe('encrypt/decrypt roundtrip', () => {
  it('roundtrips and has the nonce(12) || ct || tag(16) shape', async () => {
    const ct = await encryptIdentity(K, CONTRACT, 1n, APPLICANT, PT);
    expect(ct.length).toBe(12 + PT.length + 16);
    expect(await decryptIdentity(K, CONTRACT, 1n, APPLICANT, ct)).toEqual(PT);
  });
  it('two encryptions differ (random nonce)', async () => {
    const a = await encryptIdentity(K, CONTRACT, 1n, APPLICANT, PT);
    const b = await encryptIdentity(K, CONTRACT, 1n, APPLICANT, PT);
    expect(a).not.toEqual(b);
  });
  it('tampered ciphertext fails', async () => {
    const ct = await encryptIdentity(K, CONTRACT, 1n, APPLICANT, PT);
    const bad = new Uint8Array(ct);
    bad[bad.length - 1] ^= 0xff;
    await expect(decryptIdentity(K, CONTRACT, 1n, APPLICANT, bad)).rejects.toThrow();
  });
  it('tampered nonce fails', async () => {
    const ct = await encryptIdentity(K, CONTRACT, 1n, APPLICANT, PT);
    const bad = new Uint8Array(ct);
    bad[0] ^= 0x01;
    await expect(decryptIdentity(K, CONTRACT, 1n, APPLICANT, bad)).rejects.toThrow();
  });
  it('wrong AAD (different jobId) fails', async () => {
    const ct = await encryptIdentity(K, CONTRACT, 1n, APPLICANT, PT);
    await expect(decryptIdentity(K, CONTRACT, 2n, APPLICANT, ct)).rejects.toThrow();
  });
  it('wrong AAD (different applicant) fails', async () => {
    const ct = await encryptIdentity(K, CONTRACT, 1n, APPLICANT, PT);
    await expect(
      decryptIdentity(K, CONTRACT, 1n, '0x0000000000000000000000000000000000000004' as Address, ct),
    ).rejects.toThrow();
  });
  it('wrong key fails', async () => {
    const ct = await encryptIdentity(K, CONTRACT, 1n, APPLICANT, PT);
    await expect(
      decryptIdentity(new Uint8Array(32).fill(0x5b), CONTRACT, 1n, APPLICANT, ct),
    ).rejects.toThrow();
  });
  it('short ciphertext and wrong-length key throw before decrypt', async () => {
    await expect(decryptIdentity(K, CONTRACT, 1n, APPLICANT, new Uint8Array(10))).rejects.toThrow();
    await expect(encryptIdentity(new Uint8Array(16), CONTRACT, 1n, APPLICANT, PT)).rejects.toThrow();
  });
});
