// START HERE progress + local counts (Builder 2, round 5): the counter
// reads the same local store the apply flow writes, and visits mark steps
// 2–3. Runs in the node vitest env, so localStorage is stubbed in-memory.
import { beforeEach, describe, expect, it } from 'vitest';
import { localAppCountForJob, markStartStep, readStartProgress, totalLocalApps } from '../src/lib/progress';

const APP = {
  appId: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  jobId: 'lab-1',
  applicant: '0x0000000000000000000000000000000000000001',
  skillsHash: '0x00',
  identityHash: '0x00',
  kCommit: '0x00',
  mode: 'LAB',
  createdAt: '2026-11-29T00:00:00Z',
  status: 'Applied',
};

function installStorage(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => void map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    length: 0,
  } as Storage;
  return map;
}

describe('start-here progress', () => {
  beforeEach(() => installStorage());

  it('starts at 0 of 3 with no applications and no visits', () => {
    expect(readStartProgress()).toEqual({ apply: false, proof: false, judges: false, doneCount: 0 });
    expect(totalLocalApps()).toBe(0);
    expect(localAppCountForJob('lab-1')).toBe(0);
  });

  it('step 1 completes when a sealed application exists in the store', () => {
    installStorage({ 'cr.my-applications.v1': JSON.stringify([APP]) });
    const p = readStartProgress();
    expect(p.apply).toBe(true);
    expect(p.doneCount).toBe(1);
    expect(totalLocalApps()).toBe(1);
    expect(localAppCountForJob('lab-1')).toBe(1);
  });

  it('counts are per job, with ids normalised (lab-01 is lab-1)', () => {
    installStorage({ 'cr.my-applications.v1': JSON.stringify([{ ...APP, jobId: 'lab-01' }]) });
    expect(localAppCountForJob('lab-1')).toBe(1);
    expect(localAppCountForJob('lab-2')).toBe(0);
  });

  it('visits mark steps 2 and 3, reaching 3 of 3 after an apply', () => {
    installStorage({ 'cr.my-applications.v1': JSON.stringify([APP]) });
    markStartStep('proof');
    expect(readStartProgress().doneCount).toBe(2);
    markStartStep('judges');
    expect(readStartProgress()).toEqual({ apply: true, proof: true, judges: true, doneCount: 3 });
  });

  it('corrupt progress flags degrade to all-false instead of throwing', () => {
    installStorage({ 'cr.start-here.v1': '{not json' });
    expect(readStartProgress().doneCount).toBe(0);
    markStartStep('proof');
    expect(readStartProgress().proof).toBe(true);
  });

  it('degrades to 0 of 3 when localStorage does not exist', () => {
    delete (globalThis as unknown as { localStorage?: Storage }).localStorage;
    expect(readStartProgress()).toEqual({ apply: false, proof: false, judges: false, doneCount: 0 });
    expect(() => markStartStep('proof')).not.toThrow();
  });
});
