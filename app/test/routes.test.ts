// routes + labels + honesty-wording tests (plan §4): every route the plan
// requires is registered, every label kind exists, and the banned hype words
// never appear in app source.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), 'utf8');

const ROUTES = [
  '/',
 '/jobs', '/job/:id', '/employer', '/apply/:id', '/me', '/reviewer',
  '/proof/:id', '/judges', '/lab', '/check/:hash',
];

describe('routes', () => {
  it('registers every plan route', () => {
    const app = read('src/App.tsx');
    for (const r of ROUTES) {
      expect(app).toContain(`path="${r}"`);
    }
  });
  it('has a catch-all route', () => {
    expect(read('src/App.tsx')).toContain('path="*"');
  });
});

describe('label kinds', () => {
  it('Tag supports LIVE / RECORDED / ILLUSTRATION / SNAPSHOT / LAB / DECLARED', () => {
    const bits = read('src/components/bits.tsx');
    for (const k of ['LIVE', 'RECORDED', 'ILLUSTRATION', 'SNAPSHOT', 'LAB', 'DECLARED']) {
      expect(bits).toContain(`'${k}'`);
    }
    const css = read('src/index.css');
    for (const k of ['live', 'recorded', 'illustration', 'snapshot', 'lab', 'declared']) {
      expect(css).toContain(`.cr-tag--${k}`);
    }
  });
});

describe('honesty wording', () => {
  const BANNED = ['bias-free', 'proof of no bias', 'unbreakable', 'quantum-safe hiring', '10x'];
  it('no banned hype word in app source (excluding this test file)', () => {
    const { readdirSync, statSync } = require('node:fs') as typeof import('node:fs');
    const { join } = require('node:path') as typeof import('node:path');
    const walk = (dir: string): string[] => {
      const out: string[] = [];
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) out.push(...walk(p));
        else if (/\.(ts|tsx|css|html)$/.test(p)) out.push(p);
      }
      return out;
    };
    const srcDir = fileURLToPath(new URL('../src', import.meta.url));
    const hits: string[] = [];
    for (const f of walk(srcDir)) {
      const text = readFileSync(f, 'utf8').toLowerCase();
      for (const w of BANNED) {
        if (text.includes(w)) hits.push(`${f.split('/src/')[1]}: ${w}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
