// Flow diagram contract (taste-skill diagrams.md): five steps in turn,
// plain 1–2 word labels, one cycle of 2.5–4s.
import { describe, expect, it } from 'vitest';
import { FLOW_CYCLE_S, FLOW_STEPS } from '../src/components/FlowDiagram';

describe('flow diagram', () => {
  it('is the blind-review pipeline in order', () => {
    expect([...FLOW_STEPS]).toEqual(['Apply', 'Commit', 'Reveal', 'Sign', 'Release']);
  });
  it('labels are plain, one or two words, no jargon nodes', () => {
    for (const s of FLOW_STEPS) {
      expect(s.split(' ').length).toBeLessThanOrEqual(2);
      expect(s).toMatch(/^[A-Z][a-z]+$/);
    }
  });
  it('one cycle is inside the 2.5–4s diagram cycle', () => {
    expect(FLOW_CYCLE_S).toBeGreaterThanOrEqual(2.5);
    expect(FLOW_CYCLE_S).toBeLessThanOrEqual(4);
    expect(FLOW_CYCLE_S).toBe(3.2);
  });
});
