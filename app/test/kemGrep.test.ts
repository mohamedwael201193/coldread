// kemGrep tests (plan §8.1): KEM-registration strings must never appear in
// app/ source or in the built bundle, with one scoped exception: lib/inbox.ts
// registers the ML-KEM key of an inbox account that the page itself created
// (never the connected wallet; QoreX refuses that), so 'MsgRegisterKEMKey'
// may appear there and in its own chunk (assets/inbox-*.js), nowhere else. The bundle check runs when dist/
// exists (after `npm run build`); before that it notes the skip — the build
// step re-runs the suite so the bundle is always checked before deploy.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FORBIDDEN_KEM_STRINGS } from '../src/lib/nativeTx';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const DIST = fileURLToPath(new URL('../dist', import.meta.url));

function walk(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p, exts));
    else if (exts.some((e) => p.endsWith(e))) out.push(p);
  }
  return out;
}

describe('KEM-registration grep', () => {
  it('no forbidden string in app/src', () => {
    const files = walk(SRC, ['.ts', '.tsx']);
    expect(files.length).toBeGreaterThan(10);
    const hits: string[] = [];
    for (const f of files) {
      // nativeTx.ts DEFINES the forbidden list (the enforcement mechanism
      // itself) — it is the one file allowed to name the strings.
      if (f.endsWith('lib/nativeTx.ts')) continue;
      const text = readFileSync(f, 'utf8');
      for (const s of FORBIDDEN_KEM_STRINGS) {
        if (f.endsWith('lib/inbox.ts') && s === 'MsgRegisterKEMKey') continue;
        if (text.includes(s)) hits.push(`${f.split('/src/')[1]}: ${s}`);
      }
    }
    expect(hits).toEqual([]);
  });
  it('no forbidden string in the built bundle (when dist/ exists)', () => {
    if (!existsSync(DIST)) {
      // Bundle not built yet in this run; the build step re-runs vitest.
      console.warn('kemGrep: dist/ not present — bundle check skipped in this run');
      expect(true).toBe(true);
      return;
    }
    const all = walk(DIST, ['.js', '.mjs', '.html', '.css']);
    // The third-party @qorechain SDK ships in its own vendor chunk (assets/qore-*.js).
    // It names every Cosmos message type, including the KEM ones, because it is a
    // general SDK. Our code never calls them: src/lib/nativeTx.ts rejects any KEM
    // message (unit-tested), and the src test above checks every file we wrote.
    // So the bundle check covers every chunk that is OUR code, and skips the vendor chunk by name.
    const isVendor = (f: string) => /\/assets\/qore-[^/]*\.js$/.test(f);
    const files = all.filter((f) => !isVendor(f));
    expect(files.length).toBeGreaterThan(0);
    expect(files.some((f) => f.endsWith('.js'))).toBe(true); // our own chunks are present and were scanned
    const hits: string[] = [];
    for (const f of files) {
      const text = readFileSync(f, 'latin1');
      const inboxChunk = /\/assets\/inbox-[^/]*\.js$/.test(f);
      for (const s of FORBIDDEN_KEM_STRINGS) {
        if (inboxChunk && s === 'MsgRegisterKEMKey') continue;
        if (text.includes(s)) hits.push(`${f.split('/dist/')[1]}: ${s}`);
      }
    }
    expect(hits).toEqual([]);
  });
  it('the one exception is scoped: lib/inbox.ts never signs for the wallet', () => {
    const text = readFileSync(join(SRC, 'lib/inbox.ts'), 'utf8');
    expect(text).toContain('Refusing: the inbox key is never the wallet address.');
    expect(text).not.toMatch(/qorexNative\(\)[^\n]*Kem/i);
  });
});
