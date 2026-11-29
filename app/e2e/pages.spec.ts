// Page matrix (plan §8.9): every route loads with zero page/console errors,
// screenshots at each viewport, reduced-motion load, and a 4x CPU-throttled
// mobile scroll of the landing.
import { expect, test, type Page } from '@playwright/test';

const SHOTS = '../evidence/screenshots';

const ROUTES: [string, string][] = [
  ['/#/', 'hero'],
  ['/#/jobs', 'jobs-page'],
  ['/#/job/lab-1', 'job-page'],
  ['/#/employer', 'employer-page'],
  ['/#/apply/lab-1', 'apply-page'],
  ['/#/me', 'me-page'],
  ['/#/reviewer', 'reviewer-page'],
  ['/#/proof/lab-1', 'proof-page'],
  ['/#/judges', 'judges-page'],
  ['/#/lab', 'lab-page'],
];

async function expectClean(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

test.describe('routes load clean', () => {
  for (const [route, testid] of ROUTES) {
    test(`route ${route} loads with zero errors`, async ({ page }) => {
      const errors = await expectClean(page);
      await page.goto(route);
      await expect(page.getByTestId(testid)).toBeVisible();
      await expect(page.locator('h1').first()).toBeVisible();
      expect(errors).toEqual([]);
    });
  }

  test('landing screenshot at this viewport', async ({ page }) => {
    const errors = await expectClean(page);
    await page.goto('/#/');
    await expect(page.getByTestId('hero')).toBeVisible();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOTS}/landing-${test.info().project.name}.png`, fullPage: false });
    expect(errors).toEqual([]);
  });

  test('jobs + reviewer screenshots', async ({ page }) => {
    const errors = await expectClean(page);
    await page.goto('/#/jobs');
    await expect(page.getByTestId('jobs-list')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/jobs-${test.info().project.name}.png` });
    await page.goto('/#/reviewer');
    await expect(page.getByTestId('reviewer-key')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/reviewer-${test.info().project.name}.png` });
    expect(errors).toEqual([]);
  });

  test('proof page shows the LAB state honestly', async ({ page }) => {
    const errors = await expectClean(page);
    await page.goto('/#/proof/lab-1');
    await expect(page.getByTestId('proof-page')).toBeVisible();
    await expect(page.getByText(/Contract not deployed yet|LAB/i).first()).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('landing loads with reduced motion and no errors', async ({ page }) => {
    const errors = await expectClean(page);
    await page.goto('/#/');
    await expect(page.getByTestId('hero')).toBeVisible();
    await expect(page.getByTestId('live-strip')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe('mobile scroll under 4x CPU throttle', () => {
  test('landing scrolls end to end without errors', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'CDP CPU throttling is Chromium-only');
    test.skip(!test.info().project.name.includes('390'), 'mobile viewport only');
    const errors = await expectClean(page);
    await page.goto('/#/');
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
    expect(errors).toEqual([]);
  });
});
