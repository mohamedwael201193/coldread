// The app's API client must speak the server's real contract (api/src/validation.ts, api/api/*.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HealthSchema, submitTx, fundThrowaway } from '../src/lib/api';

afterEach(() => vi.restoreAllMocks());

function mockFetch(handler: (url: string, init?: RequestInit) => unknown) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => ({
    ok: true, status: 200, json: async () => handler(String(url), init),
  })));
}

describe('api client contract', () => {
  it('flattens the server health shape', () => {
    const h = HealthSchema.parse({
      ok: true, rpcOk: true, lastBlock: '10', contract: '0xabc',
      relayer: { address: 'qor1x', balanceUqor: '4915616', window: { live: true, remainingBlocks: '1' } },
      funder: { address: 'qor1y', balanceUqor: '10000000' },
    });
    expect(h.window?.live).toBe(true);
    expect(h.relayerBalance).toBe('4915616');
    expect(h.funderBalance).toBe('10000000');
    expect(h.lastBlock).toBe('10');
  });

  it('accepts a health report with null relayer and funder fields', () => {
    const h = HealthSchema.parse({ ok: false, relayer: { address: null, balanceUqor: null, window: null }, funder: { address: null, balanceUqor: null } });
    expect(h.window).toBeUndefined();
  });

  it('submitTx posts {data} and reads txHash', async () => {
    let body = '';
    mockFetch((url, init) => { expect(url).toContain('/api/tx'); body = String(init?.body); return { txHash: '0xabc' }; });
    const r = await submitTx('0x1234', 'apply');
    expect(JSON.parse(body)).toEqual({ data: '0x1234' });
    expect(r.tx).toBe('0xabc');
  });

  it('fundThrowaway follows challenge, proof of work, POST {address,jobId,challenge,nonce}', async () => {
    let posted: Record<string, string> = {};
    mockFetch((url, init) => {
      if (init?.method === 'POST') { posted = JSON.parse(String(init.body)); return { txHash: 'ABCD' }; }
      expect(url).toContain('/api/fund?address=0x');
      return { challenge: `${'a'.repeat(64)}.9999999999.${'b'.repeat(64)}`, bits: 8 };
    });
    const r = await fundThrowaway(1n, '0x0000000000000000000000000000000000000001');
    expect(r.tx).toBe('ABCD');
    expect(posted.jobId).toBe('1');
    expect(posted.challenge.split('.').length).toBe(3);
    expect(/^\d+$/.test(posted.nonce)).toBe(true);
  });
});
