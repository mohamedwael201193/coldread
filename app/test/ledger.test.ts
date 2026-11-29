import { describe, expect, it } from 'vitest';
import { displayBlock } from '../src/lib/ledger';

describe('displayBlock — a live block number must never move backwards', () => {
  it('shows the live block when it is ahead of the snapshot', () => {
    expect(displayBlock(10_980_000, 10_973_698)).toEqual({ block: 10_980_000, live: true });
  });
  it('falls back to the snapshot when the live node is behind it (stale node, not a rewind)', () => {
    // Parent Round 2: the live site read 10,973,698 then 10,947,347 while the
    // snapshot timestamp stayed fixed — a live number cannot go backwards.
    expect(displayBlock(10_947_347, 10_973_698)).toEqual({ block: 10_973_698, live: false });
  });
  it('falls back to the snapshot when the live fetch has not answered', () => {
    expect(displayBlock(null, 10_973_698)).toEqual({ block: 10_973_698, live: false });
  });
  it('accepts a live block exactly equal to the snapshot', () => {
    expect(displayBlock(10_973_698, 10_973_698)).toEqual({ block: 10_973_698, live: true });
  });
});
