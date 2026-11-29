// CSP tests (plan §8.1): the deployed app must serve a strict
// Content-Security-Policy — no inline scripts/styles, no wildcards, and
// connect-src limited to this app, Diana, and the Coldread API.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const vercel = JSON.parse(readFileSync(fileURLToPath(new URL('../vercel.json', import.meta.url)), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};

const csp = (): string => {
  for (const h of vercel.headers) {
    for (const kv of h.headers) {
      if (kv.key.toLowerCase() === 'content-security-policy') return kv.value;
    }
  }
  throw new Error('no Content-Security-Policy header in vercel.json');
};

describe('Content-Security-Policy', () => {
  it('exists and applies to all routes', () => {
    expect(vercel.headers.some((h) => h.source === '/(.*)')).toBe(true);
    expect(csp().length).toBeGreaterThan(50);
  });
  it('has no unsafe-inline anywhere', () => {
    expect(csp()).not.toContain('unsafe-inline');
  });
  it('has no unsafe-eval except wasm-unsafe-eval for the PQ WASM', () => {
    expect(csp()).not.toMatch(/(?<!wasm-)unsafe-eval/);
    expect(csp()).toContain('wasm-unsafe-eval');
  });
  it('default-src and script-src are self-only (plus wasm-unsafe-eval)', () => {
    const d = Object.fromEntries(csp().split(';').map((p) => p.trim().split(/\s+/)).filter((p) => p[0]).map(([k, ...v]) => [k, v]));
    expect(d['default-src']).toEqual(["'self'"]);
    expect(d['script-src']).toEqual(["'self'", "'wasm-unsafe-eval'"]);
    expect(d['style-src']).toEqual(["'self'"]);
    expect(d['object-src']).toEqual(["'none'"]);
    expect(d['frame-ancestors']).toEqual(["'none'"]);
    expect(d['base-uri']).toEqual(["'none'"]);
  });
  it('connect-src is limited to the app, Diana RPC and the Coldread API', () => {
    const d = Object.fromEntries(csp().split(';').map((p) => p.trim().split(/\s+/)).filter((p) => p[0]).map(([k, ...v]) => [k, v]));
    expect(d['connect-src']).toContain("'self'");
    expect(d['connect-src']).toContain('https://evm-testnet.qore.host');
    expect(d['connect-src']).toContain('https://coldread-api.vercel.app');
    expect(d['connect-src']).not.toContain('*');
  });
  it('has no wildcard in any directive', () => {
    for (const part of csp().split(';')) {
      expect(part.trim()).not.toContain(' *');
    }
  });
  it('sets Referrer-Policy: no-referrer', () => {
    const all = vercel.headers.flatMap((h) => h.headers);
    expect(all.find((kv) => kv.key.toLowerCase() === 'referrer-policy')?.value).toBe('no-referrer');
  });
});
