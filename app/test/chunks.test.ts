// Chunk guard: viem and the QoreChain stack MUST live in one Rollup chunk.
// Splitting them caused two failures, both seen in production builds:
//  - a cross-chunk TDZ crash at startup ("Cannot access 'Lo' before
//    initialization", 2026-11-29) — viem's keccak init calls noble-hashes'
//    64-bit split from the other chunk before its consts existed;
//  - the "Circular chunk: qore -> viem -> qore" build warning on Vercel,
//    from the deployed config still returning a separate 'viem' chunk.
// This test pins the merged config so a future split fails loudly here
// instead of on the live deploy.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const cfg = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'vite.config.ts'), 'utf8');

describe('manualChunks', () => {
  it('never returns a separate viem chunk', () => {
    expect(cfg).not.toContain("return 'viem'");
  });
  it('merges viem + the QoreChain stack into one qore chunk', () => {
    const m = cfg.match(/return 'qore';/g);
    expect(m).toBeTruthy();
    expect(m!.length).toBe(1);
    const rule = cfg.split("return 'qore'")[0].split('\n').pop() ?? '';
    for (const pkg of ['viem', '@qorechain', '@cosmjs', '@scure', '@noble', 'bip39']) {
      expect(rule).toContain(pkg);
    }
  });
});
