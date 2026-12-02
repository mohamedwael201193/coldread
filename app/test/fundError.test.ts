import { describe, expect, it } from 'vitest';
import { ApiError, explainFundError, hoursUntilUtcMidnight } from '../src/lib/api';

const ADDR = 'qor1exampleexampleexampleexampleexample0000';

describe('explainFundError', () => {
  it('explains the per-address daily limit with the reset time and a way forward', () => {
    const e = new ApiError('API /api/fund failed (HTTP 429). IpDailyLimit: daily drip limit for this network reached', 429, 'IpDailyLimit');
    const text = explainFundError(e, ADDR, new Date(Date.UTC(2026, 11, 2, 20, 30)));
    expect(text).toContain('00:00 UTC');
    expect(text).toContain('about 4 hour(s)');
    expect(text).toContain(ADDR);
    expect(text).toContain('press Apply again');
    expect(text).not.toContain('HTTP 429');
  });
  it('explains the shared funder cap', () => {
    const e = new ApiError('x', 429, 'FunderDailyCap');
    expect(explainFundError(e, ADDR)).toContain('shared funder');
  });
  it('keeps the raw reason for an unknown failure and still offers the way forward', () => {
    const text = explainFundError(new Error('network down'), ADDR);
    expect(text).toContain('network down');
    expect(text).toContain(ADDR);
  });
  it('counts hours to the next UTC midnight, at least one', () => {
    expect(hoursUntilUtcMidnight(new Date(Date.UTC(2026, 11, 2, 23, 59, 30)))).toBe(1);
    expect(hoursUntilUtcMidnight(new Date(Date.UTC(2026, 11, 2, 0, 0, 0)))).toBe(24);
  });
});
