// D3 + D5 regression (parent Round 4, Builder 3): the Diana block number
// must be labelled honestly everywhere, and the /status intro must agree
// with its rows.
//
// The two honest branches, asserted here without hard-coding which one
// the environment takes:
//  - LIVE: the displayed block is at/above the recorded snapshot and
//    increases on the next poll tick (30 s).
//  - RECORDED SNAPSHOT: the displayed block equals the snapshot block
//    and the label carries the snapshot timestamp from snapshot.json.
// In this VM Chromium cannot reach the Diana RPC or the API at all (see
// e2e/helpers.ts), so the snapshot branch is the deterministic one here;
// on a networked browser the same test exercises the live branch. No
// mocked chain data anywhere: the expected values are read from the
// committed snapshot.json itself.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { collectErrors, expectClean } from './helpers';

const SNAPSHOT = JSON.parse(
  readFileSync(fileURLToPath(new URL('../src/data/snapshot.json', import.meta.url)), 'utf8'),
) as { capturedAt: string; chain: { latestBlock: number } };
const SNAP_BLOCK = SNAPSHOT.chain.latestBlock;
const SNAP_TS = SNAPSHOT.capturedAt; // e.g. 2026-11-29T08:11:05Z
const SNAP_TS_SHORT = SNAP_TS.slice(0, 16).replace('T', ' '); // 2026-11-29 08:11

const num = (s: string | null) => Number((s ?? '').replace(/[^\d]/g, ''));

async function footerBar(page: import('@playwright/test').Page) {
  const text = (await page.locator('.cr-footer__bar').innerText()).replace(/\s+/g, ' ');
  const m = text.match(/block ([\d,]+)/);
  return { text, block: m ? num(m[1]) : NaN, live: text.includes('· live') };
}

test.describe('Diana block labelling (D3)', () => {
  test('/jobs footer block is labelled honestly (live, or snapshot + timestamp)', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/jobs');
    await expect(page.getByTestId('jobs-page')).toBeVisible();
    await expect(page.getByTestId('jobs-list')).toBeVisible();
    const first = await footerBar(page);
    expect(first.block, `footer block not parseable: ${first.text}`).not.toBeNaN();
    if (first.live) {
      // Live branch: at/above the snapshot, and increasing on the next poll.
      expect(first.block).toBeGreaterThanOrEqual(SNAP_BLOCK);
      await expect
        .poll(async () => (await footerBar(page)).block, { timeout: 45_000, intervals: [5_000] })
        .toBeGreaterThan(first.block);
    } else {
      // Snapshot branch: exactly the snapshot block, with its timestamp.
      expect(first.text).toContain('snapshot block');
      expect(first.block).toBe(SNAP_BLOCK);
      expect(first.text).toContain(`recorded ${SNAP_TS_SHORT} UTC`);
      expect(first.text).not.toContain('· live');
    }
    expectClean(c);
  });

  test('shell surfaces agree on /jobs: sidebar/top-bar block equals footer block', async ({ page }) => {
    // D3's visible symptom was two surfaces disagreeing. Both read the
    // same shared useLiveBlock state, so on one page they must match.
    const c = collectErrors(page);
    await page.goto('/jobs');
    await expect(page.getByTestId('jobs-page')).toBeVisible();
    const foot = await footerBar(page);
    const side = page.locator('.cr-side__status');
    if (await side.isVisible()) {
      const sideText = (await side.innerText()).replace(/\s+/g, ' ');
      expect(num(sideText.match(/block ([\d,]+)/)?.[1] ?? null)).toBe(foot.block);
      // innerText returns the Tag's text upper-cased by CSS, so compare
      // case-insensitively (same for the /status row states below).
      expect(sideText.toLowerCase().includes('live')).toBe(foot.live);
    }
    const mtop = page.locator('.cr-mtop__net');
    if (await mtop.isVisible()) {
      expect(num((await mtop.innerText()).match(/([\d,]+)/)?.[1] ?? null)).toBe(foot.block);
    }
    expectClean(c);
  });

  test('landing hero block equals footer block, and the Mechanism example is current', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero')).toBeVisible();
    const foot = await footerBar(page);
    const hero = (await page.getByTestId('hero-status').innerText()).replace(/\s+/g, ' ');
    expect(num(hero.match(/Diana block ([\d,]+)/)?.[1] ?? null)).toBe(foot.block);
    // The hero docket literally says "0 live jobs", so a substring check for
    // "live" is always true — use the LIVE tag itself as the live signal.
    expect(await page.getByTestId('hero-status').locator('[data-testid="tag-live"]').count()).toBe(
      foot.live ? 1 : 0,
    );
    // Mechanism curl example: the same real read as the snapshot, dated
    // today — never yesterday's block next to today's snapshot.
    const stageLog = await page.getByTestId('stage-log').innerText();
    expect(stageLog).toContain(SNAP_BLOCK.toLocaleString('en-US'));
    expect(stageLog).toContain(SNAP_TS.slice(0, 10));
    expect(stageLog).not.toContain('2026-11-28');
    const note = await page.locator('.cr-stage__note').innerText();
    expect(note).toContain(SNAP_TS.slice(0, 10));
    expectClean(c);
  });
});

test.describe('/status intro agrees with its rows (D5)', () => {
  test('intro wording matches the live/snapshot state of the rows', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/status');
    await expect(page.getByTestId('status-page')).toBeVisible();
    const intro = (await page.getByTestId('status-intro').innerText()).replace(/\s+/g, ' ');
    expect(intro).not.toContain('Live rows are read now');
    const table = page.locator('.cr-status-cards');
    const rowState = async (part: string) =>
      (await table.locator('tr', { hasText: part }).locator('td').nth(1).innerText()).replace(/\s+/g, ' ');
    const apiState = await rowState('Relayer API');
    const dianaState = await rowState('Diana RPC');
    if (intro.includes('were read just now')) {
      expect(intro).toContain('relayer API and Diana RPC');
      expect(apiState.toLowerCase()).toContain('live');
      expect(dianaState.toLowerCase()).toContain('live');
    } else if (intro.includes('relayer API row below was read just now')) {
      expect(apiState.toLowerCase()).toContain('live');
      expect(dianaState.toLowerCase()).toContain('recorded snapshot');
      expect(intro).toContain(SNAP_TS);
    } else if (intro.includes('Diana RPC row below was read just now')) {
      expect(dianaState.toLowerCase()).toContain('live');
      expect(apiState.toLowerCase()).toContain('recorded snapshot');
      expect(intro).toContain(SNAP_TS);
    } else {
      // All-snapshot branch (deterministic in this VM): intro carries the
      // snapshot timestamp and no row in the table is LIVE.
      expect(intro).toContain(`recorded snapshot from ${SNAP_TS}`);
      // the Relayer API and Diana RPC rows are asserted below; other rows (for example the contract) may be live.
      expect(apiState.toLowerCase()).toContain('recorded snapshot');
      expect(dianaState.toLowerCase()).toContain('recorded snapshot');
    }
    expectClean(c);
  });
});
