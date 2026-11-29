// Page matrix (plan §8.9): every route loads with zero page/console errors,
// screenshots at each viewport, reduced-motion load, and a 4x CPU-throttled
// mobile scroll of the landing. External fetch failures (Diana RPC / API)
// are environment noise in this VM — see e2e/helpers.ts.
import { expect, test } from '@playwright/test';
import { collectErrors, expectClean, shot } from './helpers';

const ROUTES: [string, string][] = [
  ['/', 'hero'],
  ['/jobs', 'jobs-page'],
  ['/job/lab-1', 'job-page'],
  ['/employer', 'employer-page'],
  ['/apply/lab-1', 'apply-page'],
  ['/me', 'me-page'],
  ['/me/release/0xdeadbeef', 'release-page'],
  ['/reviewer', 'reviewer-page'],
  ['/proof', 'proof-index'],
  ['/proof/lab-1', 'proof-page'],
  ['/judges', 'judges-page'],
  ['/status', 'status-page'],
  ['/lab', 'lab-page'],
];

test.describe('routes load clean', () => {
  for (const [route, testid] of ROUTES) {
    test(`route ${route} loads with zero errors`, async ({ page }) => {
      const c = collectErrors(page);
      await page.goto(route);
      await expect(page.getByTestId(testid)).toBeVisible();
      await expect(page.locator('h1').first()).toBeVisible();
      expectClean(c);
    });
  }

  test('landing screenshot at this viewport', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero')).toBeVisible();
    await page.waitForTimeout(1500);
    await shot(page, 'landing');
    expectClean(c);
  });

  test('jobs + reviewer screenshots', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/jobs');
    await expect(page.getByTestId('jobs-list')).toBeVisible();
    await shot(page, 'jobs');
    await page.goto('/reviewer');
    await expect(page.getByTestId('reviewer-key')).toBeVisible();
    await shot(page, 'reviewer');
    expectClean(c);
  });

  test('proof page shows the LAB state honestly', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/proof/lab-1');
    await expect(page.getByTestId('proof-page')).toBeVisible();
    await expect(page.getByText(/Contract not deployed yet|LAB/i).first()).toBeVisible();
    expectClean(c);
  });
});

test.describe('layout stability (R2-02)', () => {
  // Cold cache per test (fresh context): the font swap is the shift source.
  // J2 measured mobile landing CLS 0.247 and desktop /job/lab-1 0.116;
  // the bar is <0.1. Six seconds covers the font load plus the 30s
  // live-block poll's first fetch (which resolves to the snapshot here).
  const clsOf = async (page: import('@playwright/test').Page, route: string) => {
    await page.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { hadRecentInput: boolean; value: number }[]) {
          if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(route);
    await page.waitForTimeout(6000);
    return page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  };

  test('landing CLS stays under 0.1', async ({ page }) => {
    const c = collectErrors(page);
    const cls = await clsOf(page, '/');
    expect(cls).toBeLessThan(0.1);
    expectClean(c);
  });

  test('job page CLS stays under 0.1', async ({ page }) => {
    const c = collectErrors(page);
    const cls = await clsOf(page, '/job/lab-1');
    expect(cls).toBeLessThan(0.1);
    expectClean(c);
  });

  test('landing CLS stays under 0.1 even when fonts arrive late', async ({ page }) => {
    // R2-02 regression: the 3dc939e fix measured 0.0085 only because first
    // paint landed after the font swap in that harness. J2's cold-cache
    // harness paints first and measured 0.1858 in 5/5. Holding every woff2
    // for 800ms forces first paint to precede the swap, reproducing J2's
    // condition deterministically: the mobile h1 must be 3 lines in every
    // font (Rise breakAfter), so the swap moves nothing.
    test.skip(test.info().project.name !== 'chromium-390', 'mobile landing only');
    const c = collectErrors(page);
    await page.route('**/*.woff2', async (route) => {
      await new Promise((r) => setTimeout(r, 800));
      await route.continue();
    });
    const cls = await clsOf(page, '/');
    expect(cls).toBeLessThan(0.1);
    expectClean(c);
  });
});

test.describe('status cards (N-01)', () => {
  test('status page has no horizontal overflow at 390px', async ({ page }) => {
    test.skip(!test.info().project.name.includes('390'), 'mobile viewport only');
    test.skip(test.info().project.name.startsWith('webkit'), 'chromium geometry check');
    const c = collectErrors(page);
    await page.goto('/status');
    await expect(page.getByTestId('status-page')).toBeVisible();
    const overflow = await page.evaluate(() => {
      const el = document.querySelector('.cr-status-cards') as HTMLElement | null;
      return {
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        tableScroll: el ? el.scrollWidth - el.clientWidth : -1,
      };
    });
    expect(overflow.pageOverflow).toBe(0);
    expect(overflow.tableScroll).toBe(0);
    // Every Detail cell's full text is in the layout (not clipped by a
    // scroll box): the card's scrollWidth equals its clientWidth.
    expectClean(c);
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('landing loads with reduced motion and no errors', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero')).toBeVisible();
    await expect(page.getByTestId('live-strip')).toBeVisible();
    expectClean(c);
  });
});

test.describe('mobile scroll under 4x CPU throttle', () => {
  test('landing scrolls end to end without errors', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'CDP CPU throttling is Chromium-only');
    test.skip(!test.info().project.name.includes('390'), 'mobile viewport only');
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero')).toBeVisible();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const height = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < height; y += 400) {
      await page.evaluate((yy) => window.scrollTo(0, yy), y);
      await page.waitForTimeout(120);
    }
    await expect(page.locator('footer').first()).toBeVisible();
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    expectClean(c);
  });
});
