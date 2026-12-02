import { describe, expect, it } from 'vitest';
import lab from '../src/data/labAttacks.json';
import { LAB_COUNTS } from '../src/components/LiveNow';
import { DEPLOY_BLOCK } from '../src/lib/liveStats';

describe('LiveNow constants', () => {
  it('attack counts match the recorded lab run', () => {
    expect(LAB_COUNTS.rows).toBe(lab.counts.rows);
    expect(LAB_COUNTS.reverted).toBe(lab.counts.reverted);
  });
  it('event scan starts at the contract deploy block', () => {
    expect(DEPLOY_BLOCK).toBe(10_993_242n);
  });
});
