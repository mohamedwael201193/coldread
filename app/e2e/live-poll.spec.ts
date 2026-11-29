// Round 6, finding 2 regression (parent re-test 2026-11-29 12:19–12:25 EET):
// the Diana block labelled LIVE must ADVANCE in-session. On HEAD it did
// not: the footer stayed at the first-paint value for 60 s idle on /jobs
// and for ~2 min of tab clicks, refreshing only on a full reload.
//
// Root cause (see lib/liveBlock.ts): every poll tick called
// primeLiveBlock(), which returns the cached first value forever once set
// — so the 30 s interval fired but re-read nothing, and the viem/API
// fallback paths were dead code after a successful prime.
//
// The RPC is mocked here with an advancing head (+11 per request, starting
// well above the recorded snapshot so displayBlock shows it LIVE): the
// mock proves the poll logic itself — a real chain advances ~1 block/s,
// so a 30 s tick must move the number. No mocked chain data is asserted
// as real: the expected values are only "greater than the first read".
// This spec FAILS on HEAD (the number never moves) and PASSES on the fix.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectClean } from './helpers';

const SNAPSHOT = JSON.parse(
  readFileSync(fileURLToPath(new URL('../src/data/snapshot.json', import.meta.url)), 'utf8'),
) as { chain: { latestBlock: number } };
const SNAP_BLOCK = SNAPSHOT.chain.latestBlock;

const num = (s: string | null) => Number((s ?? '').replace(/[^\d]/g, ''));

async function footerBar(page: Page) {
  const text = (await page.locator('.cr-footer__bar').innerText()).replace(/\s+/g, ' ');
  const m = text.match(/block ([\d,]+)/);
  return { text, block: m ? num(m[1]) : NaN, live: text.includes('· live') };
}

/** Intercept the Diana RPC and answer eth_blockNumber with a head that
 * advances on every request — the mock chain. Returns the starting head. */
async function mockAdvancingRpc(page: Page) {
  let head = SNAP_BLOCK + 5_000;
  await page.route('https://evm-testnet.qore.host/**', async (route) => {
    head += 11;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, result: `0x${head.toString(16)}` }),
    });
  });
  return () => head;
}

test.describe('live block advances in-session (Round 6 finding 2)', () => {
  test('/jobs footer block advances without reload', async ({ page }) => {
    const c = collectErrors(page);
    await mockAdvancingRpc(page);
    await page.goto('/jobs');
    await expect(page.getByTestId('jobs-page')).toBeVisible();
    await expect(page.getByTestId('jobs-list')).toBeVisible();
    const first = await footerBar(page);
    expect(first.block, `footer block not parseable: ${first.text}`).not.toBeNaN();
    expect(first.live, `expected the mocked RPC head to show LIVE, got: ${first.text}`).toBe(true);
    expect(first.block).toBeGreaterThanOrEqual(SNAP_BLOCK);
    // One 30 s poll tick must move the number; 75 s allows the tick plus
    // load jitter. On HEAD the poll re-reads the cached prime and this
    // times out — the regression.
    const later = await expect
      .poll(async () => (await footerBar(page)).block, { timeout: 75_000, intervals: [2_000] })
      .toBeGreaterThan(first.block);
    void later;
    const after = await footerBar(page);
    console.log(`live-poll /jobs: ${first.block} -> ${after.block} without reload`);
    expectClean(c);
  });

  test('block keeps advancing after client-side tab navigation (no reload)', async ({ page }) => {
    const c = collectErrors(page);
    await mockAdvancingRpc(page);
    await page.goto('/jobs');
    await expect(page.getByTestId('jobs-page')).toBeVisible();
    const first = await footerBar(page);
    expect(first.live, `expected LIVE on /jobs, got: ${first.text}`).toBe(true);
    // Client-side navigation: the shell (and its poll) stays mounted.
    await page.getByTestId('tab-lab').click();
    await expect(page.getByTestId('lab-page')).toBeVisible();
    await page.getByTestId('tab-jobs').click();
    await expect(page.getByTestId('jobs-page')).toBeVisible();
    const later = await expect
      .poll(async () => (await footerBar(page)).block, { timeout: 75_000, intervals: [2_000] })
      .toBeGreaterThan(first.block);
    void later;
    const after = await footerBar(page);
    console.log(`live-poll nav: ${first.block} -> ${after.block} across tab switches, no reload`);
    expectClean(c);
  });
});
