// leakcheck tests (plan §8.4): the corpus the helper must catch, and the
// clean text it must let through. Severities: block disables Submit.
import { describe, expect, it } from 'vitest';
import { leakCheck } from '../src/lib/leakcheck';

const kinds = (text: string, opts?: Parameters<typeof leakCheck>[1]) =>
  leakCheck(text, opts).map((f) => `${f.severity}:${f.kind}`);

describe('block findings', () => {
  it('email addresses block', () => {
    expect(kinds('Reach me at dev@example.com for details')).toContain('block:email');
  });
  it('phone numbers block', () => {
    expect(kinds('Call +20 100 123 4567 anytime')).toContain('block:phone');
    expect(kinds('My number is 01001234567')).toContain('block:phone');
  });
  it('URLs block', () => {
    expect(kinds('See https://example.com/portfolio')).toContain('block:url');
    expect(kinds('My site www.example.dev')).toContain('block:url');
  });
  it('handles and profile links block', () => {
    expect(kinds('Find me @devmo on X')).toContain('block:handle');
    expect(kinds('github.com/mohamedwael201193 has my work')).toContain('block:handle');
    expect(kinds('linkedin.com/in/someone')).toContain('block:handle');
  });
  it('name introductions block', () => {
    expect(kinds('Hi, my name is Mohamed Wael')).toContain('block:name-intro');
    expect(kinds('I am Sara Ahmed, a designer')).toContain('block:name-intro');
  });
});

describe('warn findings', () => {
  it('age hints warn', () => {
    expect(kinds("I'm 28 with five years of experience")).toContain('warn:age');
    expect(kinds('Born in 1998, I started coding early')).toContain('warn:age');
  });
  it('gendered self-descriptions warn', () => {
    expect(kinds('As a woman in engineering, I lead teams')).toContain('warn:gendered');
  });
});

describe('own-name tokens', () => {
  it('flags the applicant’s own name tokens from Part 2', () => {
    const f = leakCheck('Wael built the payment flow', { ownNameTokens: ['wael', 'mohamed'] });
    expect(f.some((x) => x.kind === 'own-name')).toBe(true);
  });
  it('does not flag unrelated names', () => {
    expect(leakCheck('Sara built the payment flow', { ownNameTokens: ['wael'] })).toEqual([]);
  });
});

describe('clean text', () => {
  it('passes structured skills answers', () => {
    const text = [
      'Q1: Built a Postgres-backed invoicing service handling 40k rows, with idempotent webhooks.',
      'Q2: Replaced a polling loop with a queue; p95 latency fell from 900ms to 120ms.',
      'Q3: Wrote the runbook and the rollback plan; on-call rotation covered the release.',
    ].join(' ');
    expect(leakCheck(text)).toEqual([]);
  });
  it('de-duplicates repeated matches', () => {
    const f = leakCheck('a@b.com and a@b.com again');
    expect(f.filter((x) => x.kind === 'email').length).toBe(1);
  });
});
