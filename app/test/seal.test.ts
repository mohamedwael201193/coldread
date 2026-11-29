// seal tests (plan §2.4): real QoreSeal hybrid (ML-KEM-1024 + X25519)
// roundtrips with the public BIP-39 test mnemonic (abandon x11 + about).
// No network, no chain — sealing never registers a key.
import { describe, expect, it } from 'vitest';
import type { Hex } from 'viem';
import { appIdOf } from '../src/lib/digests';
import {
  envelopeSizeFor,
  inspectEnvelope,
  openKey,
  openSkills,
  recipientOfKeys,
  sealKey,
  sealKeysFromMnemonic,
  sealSkills,
  type SealRecipient,
} from '../src/lib/seal';

const MNEMONIC = `${'abandon '.repeat(11)}about`;
const JOB_ID = 1n;
const APPLICANT = '0x0000000000000000000000000000000000000003' as Hex;
const APP_ID = appIdOf(JOB_ID, APPLICANT as `0x${string}`);
const PT = new TextEncoder().encode(JSON.stringify({ q1: 'Built a Postgres invoicing service.', q2: 'Cut p95 from 900ms to 120ms.' }));

const panel = (n: number) => Array.from({ length: n }, (_, i) => sealKeysFromMnemonic(MNEMONIC, i));
const recipients = (keys: ReturnType<typeof sealKeysFromMnemonic>[]): SealRecipient[] =>
  keys.map(recipientOfKeys);

describe('seal roundtrip', () => {
  for (const n of [3, 4, 5]) {
    it(`hybrid n=${n} seals and every panel member opens`, () => {
      const keys = panel(n);
      const env = sealSkills({ jobId: JOB_ID, appId: APP_ID, recipients: recipients(keys), sealMode: 'hybrid' }, PT);
      expect(env.length).toBeGreaterThan(PT.length);
      for (const k of keys) {
        expect(openSkills(k, env, JOB_ID, APP_ID)).toEqual(PT);
      }
    });
  }
  it('envelope size equals the published formula', () => {
    const keys = panel(3);
    const env = sealSkills({ jobId: JOB_ID, appId: APP_ID, recipients: recipients(keys), sealMode: 'hybrid' }, PT);
    expect(env.length).toBe(envelopeSizeFor('hybrid', 3, PT.length));
    expect(inspectEnvelope(env)).toMatchObject({ mode: 'hybrid', recipients: 3 });
  });
  it('mlkem mode roundtrips too', () => {
    const keys = panel(3);
    const env = sealSkills({ jobId: JOB_ID, appId: APP_ID, recipients: recipients(keys), sealMode: 'mlkem' }, PT);
    expect(env.length).toBe(envelopeSizeFor('mlkem', 3, PT.length));
    expect(openSkills(keys[0], env, JOB_ID, APP_ID)).toEqual(PT);
  });
});

describe('seal refusal', () => {
  it('a non-recipient cannot open', () => {
    const keys = panel(3);
    const env = sealSkills({ jobId: JOB_ID, appId: APP_ID, recipients: recipients(keys), sealMode: 'hybrid' }, PT);
    const outsider = sealKeysFromMnemonic(MNEMONIC, 9);
    expect(() => openSkills(outsider, env, JOB_ID, APP_ID)).toThrow();
  });
  it('wrong AAD (different appId) refuses', () => {
    const keys = panel(3);
    const env = sealSkills({ jobId: JOB_ID, appId: APP_ID, recipients: recipients(keys), sealMode: 'hybrid' }, PT);
    const otherApp = appIdOf(2n, APPLICANT as `0x${string}`);
    expect(() => openSkills(keys[0], env, JOB_ID, otherApp)).toThrow();
  });
  it('wrong AAD (different jobId) refuses', () => {
    const keys = panel(3);
    const env = sealSkills({ jobId: JOB_ID, appId: APP_ID, recipients: recipients(keys), sealMode: 'hybrid' }, PT);
    expect(() => openSkills(keys[0], env, 2n, APP_ID)).toThrow();
  });
  it('empty recipient list refuses', () => {
    expect(() => sealSkills({ jobId: JOB_ID, appId: APP_ID, recipients: [], sealMode: 'hybrid' }, PT)).toThrow();
  });
  it('tampered envelope refuses', () => {
    const keys = panel(3);
    const env = sealSkills({ jobId: JOB_ID, appId: APP_ID, recipients: recipients(keys), sealMode: 'hybrid' }, PT);
    const bad = new Uint8Array(env);
    bad[bad.length - 1] ^= 0xff;
    expect(() => openSkills(keys[0], bad, JOB_ID, APP_ID)).toThrow();
  });
});

describe('sealKey / openKey (employer K envelope)', () => {
  it('roundtrips to the employer only', () => {
    const employer = sealKeysFromMnemonic(MNEMONIC, 0);
    const K = new Uint8Array(32).fill(0x7e);
    const env = sealKey(
      { jobId: JOB_ID, appId: APP_ID, recipients: [recipientOfKeys(employer)], sealMode: 'hybrid', employer: recipientOfKeys(employer) },
      K,
    );
    expect(openKey(employer, env, APP_ID)).toEqual(K);
    const other = sealKeysFromMnemonic(MNEMONIC, 1);
    expect(() => openKey(other, env, APP_ID)).toThrow();
  });
});

describe('key derivation', () => {
  it('is deterministic per mnemonic + index, distinct per index', () => {
    const a = sealKeysFromMnemonic(MNEMONIC, 0);
    const b = sealKeysFromMnemonic(MNEMONIC, 0);
    const c = sealKeysFromMnemonic(MNEMONIC, 1);
    expect(a.mlkemPublicKey).toEqual(b.mlkemPublicKey);
    expect(a.mlkemPublicKey).not.toEqual(c.mlkemPublicKey);
    expect(a.mlkemPublicKey.length).toBe(1568);
  });
});
