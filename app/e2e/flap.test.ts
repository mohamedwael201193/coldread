// Flap hover, round 6 (Builder 1, r6-flap) — the parent's round-6 re-test
// found the flap STILL does not lift in a real browser (4th round), while
// J2's Playwright probes kept passing. Root causes, measured on HEAD
// f097876 against the preview build (see EnvelopeField.tsx header):
//  (R6-A) prefers-reduced-motion: the rAF loop never started under
//    `prefers-reduced-motion: reduce`, so the canvas was one dead still
//    frame: stepped hover changed 0.000% of pixels and the wax seal sat
//    frozen, while the byte-inspect label still updated (React state) —
//    exactly the parent's report. Any browser that re-tests with reduced
//    motion therefore saw a dead envelope.
//  (R6-B) hover state was event-only: a pointer that moved onto the
//    canvas BEFORE the listeners attached (load race) left `hovering`
//    false with no further event to correct it. The loop now also polls
//    `canvas.matches(':hover')` every frame.
//  A pointer that NEVER moves after load fires no event and Chromium
//  leaves `:hover` false (verified: viewport resize and scroll do not
//  recompute it) — no DOM API can see such a pointer, so no code can
//  lift the flap for it. The honest boundary is pinned by the
//  "parked mouse" test below: one pixel of movement must engage it.
//
// Thresholds: pixel change > 0.2% of canvas pixels (the hero.spec bar —
// far above the ~0.05% a single hot-cell highlight changes) and wax-seal
// rise >= 15 device px (the hover opening is now ~60px above the cycle
// peak, so 15 is a strict bar with ample margin, not a tight fit).
import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectClean } from './helpers';

test.use({ viewport: { width: 1920, height: 1080 } });

// Top edge (device px) of the wax seal: the only pixels painted #9E2B1E.
// Scans top-down, so it is the seal's highest point — the flap apex.
async function sealTop(page: Page): Promise<number> {
  return page.evaluate(() => {
    const cv = document.querySelector('.cr-envelope canvas') as HTMLCanvasElement;
    const ctx = cv.getContext('2d')!;
    const img = ctx.getImageData(0, 0, cv.width, cv.height);
    for (let y = 0; y < cv.height; y++) {
      for (let x = 0; x < cv.width; x++) {
        const i = (y * cv.width + x) * 4;
        if (Math.abs(img.data[i] - 158) <= 6 && Math.abs(img.data[i + 1] - 43) <= 6 && Math.abs(img.data[i + 2] - 30) <= 6) {
          return y;
        }
      }
    }
    return Infinity;
  });
}

async function snapBase(page: Page, name: string) {
  await page.evaluate((n) => {
    const cv = document.querySelector('.cr-envelope canvas') as HTMLCanvasElement;
    (window as unknown as Record<string, ImageData>)[n] =
      cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height);
  }, name);
}

async function diffVs(page: Page, name: string): Promise<number> {
  return page.evaluate((n) => {
    const cv = document.querySelector('.cr-envelope canvas') as HTMLCanvasElement;
    const ctx = cv.getContext('2d')!;
    const now = ctx.getImageData(0, 0, cv.width, cv.height);
    const base = (window as unknown as Record<string, ImageData>)[n];
    let changed = 0;
    const pixels = now.data.length / 4;
    for (let i = 0; i < now.data.length; i += 4) {
      if (
        Math.abs(now.data[i] - base.data[i]) > 12 ||
        Math.abs(now.data[i + 1] - base.data[i + 1]) > 12 ||
        Math.abs(now.data[i + 2] - base.data[i + 2]) > 12
      ) changed++;
    }
    return changed / pixels;
  }, name);
}

async function canvasCentre(page: Page) {
  const box = (await page.locator('.cr-envelope canvas').boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test.describe('flap lifts under a real hover, reduced motion (round 6)', () => {
  test.use({ reducedMotion: 'reduce' });

  test('stepped hover lifts the flap (R6-A)', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'canvas pixel comparison is Chromium-only');
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero-specimen')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    const settled = await sealTop(page);
    expect(settled, 'wax seal not found in the settled frame').not.toBe(Infinity);
    await snapBase(page, '__r6Base');
    await page.locator('.cr-envelope canvas').screenshot({ path: '../evidence/screenshots/flap-r6-reduced-before.png' });
    const { x, y } = await canvasCentre(page);
    await page.mouse.move(x, y, { steps: 12 });
    // Hover lift eases over ~140ms; 1200ms is fully settled.
    await page.waitForTimeout(1200);
    const lifted = await sealTop(page);
    await page.locator('.cr-envelope canvas').screenshot({ path: '../evidence/screenshots/flap-r6-reduced-after.png' });
    const diff = await diffVs(page, '__r6Base');
    await expect(page.getByTestId('byte-inspect')).toContainText('byte #');
    expect(diff, `reduced-motion hover changed only ${(diff * 100).toFixed(3)}% of canvas pixels — flap did not lift (HEAD: 0.000%)`).toBeGreaterThan(0.002);
    expect(lifted, 'wax seal not found in the hovered frame').not.toBe(Infinity);
    const rise = settled - lifted;
    expect(rise, `wax seal rose only ${rise} device px on hover under reduced motion (settled ${settled}, hovered ${lifted})`).toBeGreaterThanOrEqual(15);
    expectClean(c);
  });

  test('pointer already over the canvas re-lifts after pointerleave (R6-B)', async ({ page, browserName }) => {
    // Load-race state, constructed deterministically: the pointer sits
    // over the canvas (`:hover` true) while the component believes it is
    // not hovering — exactly what happens when the pointer moved onto the
    // canvas before the listeners attached. A synthetic pointerleave puts
    // the component in that state; on HEAD nothing ever corrects it (the
    // flap settles back), on the fix the per-frame `:hover` poll
    // re-engages the lift within one frame.
    test.skip(browserName !== 'chromium', 'canvas pixel comparison is Chromium-only');
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero-specimen')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    // The `:hover` poll is mouse-only by design (on coarse pointers
    // `:hover` can stick after a tap, and taps manage `hovering`
    // themselves) — this test is meaningless on a touch device.
    const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
    test.skip(coarse, 'R6-B poll is mouse-only; touch manages hovering via tap');
    const settled = await sealTop(page);
    expect(settled, 'wax seal not found in the settled frame').not.toBe(Infinity);
    const { x, y } = await canvasCentre(page);
    await page.mouse.move(x, y, { steps: 12 });
    await page.waitForTimeout(1200);
    const lifted = await sealTop(page);
    expect(settled - lifted, 'hover did not lift the flap before the pointerleave').toBeGreaterThanOrEqual(15);
    await page.dispatchEvent('.cr-envelope canvas', 'pointerleave');
    await page.waitForTimeout(1200);
    const afterLeave = await sealTop(page);
    expect(afterLeave, 'wax seal not found after pointerleave').not.toBe(Infinity);
    const rise = settled - afterLeave;
    expect(rise, `flap settled back after pointerleave although the pointer is still over the canvas (settled ${settled}, after leave ${afterLeave})`).toBeGreaterThanOrEqual(15);
    expectClean(c);
  });

  test('parked mouse from load lifts on a 1px nudge', async ({ page, browserName }) => {
    // The parked-mouse boundary: the mouse is positioned over the canvas,
    // the page reloads, and the mouse then NEVER moves — no event fires
    // and Chromium leaves `:hover` false, so the flap cannot know the
    // pointer is there (no DOM API exposes a stationary pointer). The
    // smallest real movement — one pixel — must then engage the lift.
    // On HEAD this fails at 0.000% (R6-A: the loop is dead under reduced
    // motion); on the fix it lifts.
    test.skip(browserName !== 'chromium', 'canvas pixel comparison is Chromium-only');
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero-specimen')).toBeVisible();
    const { x, y } = await canvasCentre(page);
    await page.mouse.move(x, y, { steps: 8 });
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.getByTestId('hero-specimen')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    const settled = await sealTop(page);
    expect(settled, 'wax seal not found in the settled frame').not.toBe(Infinity);
    await snapBase(page, '__r6Parked');
    const { x: x2, y: y2 } = await canvasCentre(page);
    await page.mouse.move(x2 + 1, y2, { steps: 1 });
    await page.waitForTimeout(1200);
    const lifted = await sealTop(page);
    const diff = await diffVs(page, '__r6Parked');
    await expect(page.getByTestId('byte-inspect')).toContainText('byte #');
    expect(diff, `1px-nudge hover changed only ${(diff * 100).toFixed(3)}% of canvas pixels — flap did not lift (HEAD: 0.000%)`).toBeGreaterThan(0.002);
    expect(lifted, 'wax seal not found in the hovered frame').not.toBe(Infinity);
    const rise = settled - lifted;
    expect(rise, `wax seal rose only ${rise} device px on a 1px-nudge hover (settled ${settled}, hovered ${lifted})`).toBeGreaterThanOrEqual(15);
    expectClean(c);
  });
});

test.describe('flap lifts under a real hover, motion on (round 6)', () => {
  test('motion running: stepped hover beats the automatic cycle peak', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'canvas pixel comparison is Chromium-only');
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero-specimen')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(2000);
    // A full 8s breathing cycle, sampled: the smallest seal top is the
    // cycle peak (highest the flap ever rises on its own).
    let cyclePeak = Infinity;
    for (let i = 0; i < 9; i++) {
      const t = await sealTop(page);
      if (t < cyclePeak) cyclePeak = t;
      await page.waitForTimeout(1000);
    }
    expect(cyclePeak, 'wax seal not found during the cycle').not.toBe(Infinity);
    await snapBase(page, '__r6Run');
    const { x, y } = await canvasCentre(page);
    await page.mouse.move(x, y, { steps: 12 });
    await page.waitForTimeout(1200);
    let hoverTop = Infinity;
    for (let i = 0; i < 3; i++) {
      const t = await sealTop(page);
      if (t < hoverTop) hoverTop = t;
      await page.waitForTimeout(600);
    }
    const diff = await diffVs(page, '__r6Run');
    await expect(page.getByTestId('byte-inspect')).toContainText('byte #');
    expect(diff, `running-motion hover changed only ${(diff * 100).toFixed(3)}% of canvas pixels`).toBeGreaterThan(0.002);
    expect(hoverTop, 'wax seal not found while hovered').not.toBe(Infinity);
    const abovePeak = cyclePeak - hoverTop;
    expect(abovePeak, `hovered flap rose only ${abovePeak} device px above the automatic cycle peak (peak top ${cyclePeak}, hovered top ${hoverTop})`).toBeGreaterThanOrEqual(10);
    expectClean(c);
  });

  test('motion paused: stepped hover lifts the flap', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'canvas pixel comparison is Chromium-only');
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero-specimen')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: 'Pause motion' }).click();
    await page.waitForTimeout(300);
    const settled = await sealTop(page);
    expect(settled, 'wax seal not found in the paused frame').not.toBe(Infinity);
    await snapBase(page, '__r6Paused');
    const { x, y } = await canvasCentre(page);
    await page.mouse.move(x, y, { steps: 12 });
    await page.waitForTimeout(1200);
    const lifted = await sealTop(page);
    const diff = await diffVs(page, '__r6Paused');
    await expect(page.getByTestId('byte-inspect')).toContainText('byte #');
    expect(diff, `paused hover changed only ${(diff * 100).toFixed(3)}% of canvas pixels — flap did not lift`).toBeGreaterThan(0.002);
    expect(lifted, 'wax seal not found in the hovered frame').not.toBe(Infinity);
    const rise = settled - lifted;
    expect(rise, `wax seal rose only ${rise} device px on paused hover (paused ${settled}, hovered ${lifted})`).toBeGreaterThanOrEqual(15);
    expectClean(c);
  });

  test('byte inspect still works on hover', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'canvas pixel comparison is Chromium-only');
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero-specimen')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    const { x, y } = await canvasCentre(page);
    await page.mouse.move(x, y, { steps: 12 });
    await expect(page.getByTestId('byte-inspect')).toContainText(/^byte #[\d,]+ · 0x[0-9a-f]{2}$/);
    expectClean(c);
  });
});
