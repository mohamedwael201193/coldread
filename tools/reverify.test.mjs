// The default-rule check must read the revealed score docs' real shape
// ({v, jobId, memberIdx, label, doc:[{appId, scores, recused}]}) and rank by
// the sum of scores with ties broken by the lower appId. It used to read the
// envelope, sum v/jobId/memberIdx, and report a false "matches=no" for job 4.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkShortlist } from './reverify.mjs';

const LEDGER = JSON.parse(
  readFileSync(fileURLToPath(new URL('../evidence/ledger.json', import.meta.url)), 'utf8'),
);

describe('checkShortlist default rule', () => {
  it('matches job 4: three-way tie at 42, lower appId wins', () => {
    const r = checkShortlist(LEDGER, '4');
    expect(r.fails).toBe(0);
    expect(r.matchesDefault).toBe(true);
  });

  it('reports a mismatch when the committed shortlist is not the rule’s pick', () => {
    const copy = JSON.parse(JSON.stringify(LEDGER));
    const jobs = Array.isArray(copy.jobs) ? copy.jobs : Object.values(copy.jobs);
    const job = jobs.find((j) => String(j.jobId) === '4');
    job.shortlist.appIds = ['0xe3286f89fac1c7d7d9e77fcd1c822737ed71d5d8dbe29bdb09b953fa6c1ad71f'];
    const r = checkShortlist(copy, '4');
    expect(r.matchesDefault).toBe(false);
  });
});
