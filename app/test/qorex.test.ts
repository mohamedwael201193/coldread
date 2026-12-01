// QoreX wallet glue: detection without a window, the capability fallback for
// app 1.2.0, the exact nine-line attestation text, the one-use nonce, the
// honest label after a check, and how an API refusal is read back. No network
// and no wallet: fetch is stubbed and the provider is a plain object.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  attestationLabel,
  canSignMessage,
  explainVerifyFailure,
  jobAttestation,
  qorexNative,
  randomNonce,
  siteHost,
  verifyAttestation,
  type QorexMessageSignature,
} from '../src/lib/qorex';

const SIG: QorexMessageSignature = {
  signatureType: 'ml-dsa-87-hybrid',
  classical: { keyType: 'secp256k1', publicKey: 'AAAA', signature: 'BBBB' },
  pq: { algorithmId: 1, signature: 'CCCC' },
};

const FIELDS = {
  qor: 'qor1abc',
  paramsHash: '0x' + '11'.repeat(32),
  metaHash: '0x' + '22'.repeat(32),
  domain: 'coldread-app.vercel.app',
  nonce: 'a'.repeat(32),
  issuedAt: '2026-12-01T17:00:00.000Z',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('qorexNative', () => {
  it('is undefined with no window at all', () => {
    expect(qorexNative()).toBeUndefined();
  });

  it('finds the injected provider when a window carries one', () => {
    vi.stubGlobal('window', { qorex: { native: { enable: async () => ({}), getKey: async () => ({}), signAndBroadcast: async () => ({}) } } });
    expect(qorexNative()).toBeDefined();
  });
});

describe('canSignMessage (capability check, with the 1.2.0 fallback)', () => {
  const base = { enable: async () => ({}), getKey: async () => ({}), signAndBroadcast: async () => ({}) };

  it('is false with no provider', () => {
    expect(canSignMessage(undefined)).toBe(false);
  });

  it('is false when neither the capability nor the method is there', () => {
    expect(canSignMessage({ ...base } as never)).toBe(false);
  });

  it('trusts the declared capability', () => {
    expect(canSignMessage({ ...base, capabilities: ['signArbitrary'] } as never)).toBe(true);
  });

  it('falls back to the method itself, which is how app 1.2.0 is covered', () => {
    expect(canSignMessage({ ...base, signArbitrary: async () => SIG } as never)).toBe(true);
  });
});

describe('jobAttestation', () => {
  it('is nine lines, one field per line, in a fixed order', () => {
    expect(jobAttestation(FIELDS).split('\n')).toEqual([
      'Coldread job attestation',
      'version: 1',
      'domain: coldread-app.vercel.app',
      'chain: qorechain-diana',
      'employer: qor1abc',
      `paramsHash: ${FIELDS.paramsHash}`,
      `metaHash: ${FIELDS.metaHash}`,
      `nonce: ${'a'.repeat(32)}`,
      'issuedAt: 2026-12-01T17:00:00.000Z',
    ]);
  });

  it('changes when any one field changes, so one attestation cannot cover another job, site or moment', () => {
    const base = jobAttestation(FIELDS);
    expect(jobAttestation({ ...FIELDS, metaHash: '0x' + '23'.repeat(32) })).not.toBe(base);
    expect(jobAttestation({ ...FIELDS, domain: 'evil.example' })).not.toBe(base);
    expect(jobAttestation({ ...FIELDS, nonce: 'b'.repeat(32) })).not.toBe(base);
    expect(jobAttestation({ ...FIELDS, issuedAt: '2026-12-01T17:00:01.000Z' })).not.toBe(base);
  });
});

describe('randomNonce', () => {
  it('is 32 hex characters and never repeats', () => {
    const a = randomNonce();
    const b = randomNonce();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(b).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toBe(b);
  });
});

describe('siteHost', () => {
  it('is empty with no location, and the host lowercased with one', () => {
    expect(siteHost()).toBe('');
    vi.stubGlobal('location', { host: 'Coldread-App.Vercel.app' });
    expect(siteHost()).toBe('coldread-app.vercel.app');
  });
});

describe('verifyAttestation', () => {
  it('reads the API ok body, including which halves were proven', async () => {
    vi.stubGlobal('fetch', async () =>
      new Response(
        JSON.stringify({ ok: true, possessionProven: true, signatureType: 'ml-dsa-87-hybrid', pqPresent: true, hybridProven: true }),
        { status: 200 },
      ),
    );
    const r = await verifyAttestation('qor1abc', 'msg', SIG);
    expect(r).toEqual({ ok: true, possessionProven: true, signatureType: 'ml-dsa-87-hybrid', pqPresent: true, hybridProven: true });
  });

  it('reads the API error body and keeps its code', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { code: 'KEY_NOT_REGISTERED', message: 'no key' } }), { status: 422 }));
    const r = await verifyAttestation('qor1abc', 'msg', SIG);
    expect(r).toEqual({ ok: false, code: 'KEY_NOT_REGISTERED', message: 'no key' });
  });

  it('says which HTTP status when the body is not JSON', async () => {
    vi.stubGlobal('fetch', async () => new Response('nope', { status: 502 }));
    const r = await verifyAttestation('qor1abc', 'msg', SIG);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('HTTP502');
  });
});

describe('attestationLabel', () => {
  it('claims both halves only when both were proven', () => {
    const text = attestationLabel({ possessionProven: true, hybridProven: true, signatureType: 'ml-dsa-87-hybrid' }, 'qor1abc');
    expect(text).toContain('classical and post-quantum halves both proven');
    expect(text).toContain('one-use nonce');
  });

  it('says classical half only when the post-quantum half was not proven', () => {
    const text = attestationLabel({ possessionProven: false, hybridProven: false, signatureType: 'secp256k1' }, 'qor1abc');
    expect(text).toContain('classical half only');
    expect(text).toContain('does not claim more');
    expect(text).not.toContain('both proven');
  });
});

describe('explainVerifyFailure', () => {
  it('tells a person what to do about an unregistered key', () => {
    expect(explainVerifyFailure('KEY_NOT_REGISTERED', 'x')).toContain('transaction from QoreX first');
  });

  it('explains a replayed nonce and a stale time', () => {
    expect(explainVerifyFailure('ReplayedAttestation', 'x')).toContain('one-use nonce');
    expect(explainVerifyFailure('AttestationIssuedAt', 'x')).toContain('ten-minute window');
  });

  it('passes an unknown code through with its message', () => {
    expect(explainVerifyFailure('WEIRD', 'something odd')).toBe('WEIRD: something odd');
  });
});
