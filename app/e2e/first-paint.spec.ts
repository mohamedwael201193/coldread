// Round 5, Fixes 4–6 (parent re-test 2026-11-29 10:59–11:04 EET):
// at first paint the Diana block was the 08:11 UTC snapshot (~2,070
// blocks behind) presented as current, the Mechanism note dressed that
// snapshot as a "live read", and the top nav showed a green dot while the
// value was still the snapshot.
//
// The honest first-paint states, asserted here as soon as each surface is
// visible (the earliest Playwright can observe first paint):
//  - snapshot: the block number carries its time visibly
//    ("snapshot · recorded 08:11 UTC"), the top nav has NO green dot,
//    the Mechanism note says "recorded snapshot … not a live read".
//  - live: the LIVE tag / "· live" shows and the top-nav dot is present.
// In this VM Chromium cannot reach the Diana RPC or the API at all (see
// e2e/helpers.ts), so the snapshot branch is the deterministic one here;
// on a networked browser the same test exercises the live branch. No
// mocked chain data anywhere: expected values are read from the
// committed snapshot.json itself.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { collectErrors, expectClean } from './helpers';

const SNAPSHOT = JSON.parse(
  readFileSync(fileURLToPath(new URL('../src/data/snapshot.json', import.meta.url)), 'utf8'),
) as { capturedAt: string; chain: { latestBlock: number } };
const SNAP_BLOCK = SNAPSHOT.chain.latestBlock;
const SNAP_TIME = SNAPSHOT.capturedAt.slice(11, 16); // e.g. "08:11"
const SNAP_TS_SHORT = SNAPSHOT.capturedAt.slice(0, 16).replace('T', ' '); // 2026-11-29 08:11

test.describe('first paint is honest (Round 5)', () => {
  test('landing at first paint: snapshot block labelled with its time, no green dot in the top nav', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero')).toBeVisible();
    const hero = (await page.getByTestId('hero-status').innerText()).replace(/\s+/g, ' ');
    // Branch on which value the hero is showing BEFORE asserting the value.
    // This test used to assert the snapshot block first, so on a networked
    // browser (where the live read lands and the hero carries the live block)
    // it failed on prod while passing in the offline VM.
    const heroLive = (await page.getByTestId('hero-status').locator('[data-testid="tag-live"]').count()) > 0;
    if (heroLive) {
      // Live branch: the hero carries the live block, not the snapshot's, and
      // the top-nav green dot may show because the live read landed.
      expect(hero).toContain('Diana block');
      expect(hero).not.toContain('snapshot');
      expect(await page.locator('.cr-nav__net .cr-dot').count()).toBe(1);
    } else {
      // Snapshot branch (deterministic in this VM): the snapshot's own block
      // and time are visible text, and there is no green dot in the top nav.
      expect(hero).toContain(`Diana block ${SNAP_BLOCK.toLocaleString('en-US')}`);
      expect(hero).toContain('snapshot');
      expect(hero).toContain(`recorded ${SNAP_TIME} UTC`);
      expect(await page.locator('.cr-nav__net .cr-dot').count()).toBe(0);
    }
    // Fix 5 — Mechanism note: states the snapshot honestly, never as a
    // live read. Static text, so this holds in both branches.
    const note = await page.locator('.cr-stage__note').innerText();
    expect(note).toContain('recorded snapshot');
    expect(note).toContain(`block ${SNAP_BLOCK.toLocaleString('en-US')}`);
    expect(note).toContain(SNAPSHOT.capturedAt.slice(0, 10));
    expect(note).toContain(`${SNAP_TIME} UTC`);
    expect(note).toContain('not a live read');
    expect(note).not.toContain('read live');
    expectClean(c);
  });

  test('app shell at first paint: sidebar and mobile chip show snapshot, footer carries the timestamp', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/jobs');
    await expect(page.getByTestId('jobs-page')).toBeVisible();
    const foot = (await page.locator('.cr-footer__bar').innerText()).replace(/\s+/g, ' ');
    const footLive = foot.includes('· live');
    if (!footLive) {
      expect(foot).toContain('snapshot block');
      expect(foot).toContain(`recorded ${SNAP_TS_SHORT} UTC`);
    }
    const side = page.locator('.cr-side__status');
    if (await side.isVisible()) {
      const sideText = (await side.innerText()).replace(/\s+/g, ' ');
      if (footLive) {
        expect(sideText.toLowerCase()).toContain('live');
      } else {
        // Fix 4: snapshot time is visible text, block line qualified.
        expect(sideText).toContain(`snapshot ${SNAP_TIME} UTC`);
        expect(sideText).toContain('· snapshot');
        expect(sideText.toLowerCase()).not.toContain('live');
      }
    }
    const mtop = page.locator('.cr-mtop__net');
    if (await mtop.isVisible()) {
      // N-05 preserved: mobile chip shows "· snapshot" visibly, with no
      // green dot, while the value is the snapshot.
      const mtopText = await mtop.innerText();
      if (footLive) {
        expect(mtopText).toContain('· live');
        expect(await mtop.locator('.cr-dot').count()).toBe(1);
      } else {
        expect(mtopText).toContain('· snapshot');
        expect(await mtop.locator('.cr-dot').count()).toBe(0);
      }
    }
    expectClean(c);
  });
});
