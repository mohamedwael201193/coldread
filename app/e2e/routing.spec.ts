// Routing (D2): unknown routes render a real 404 page — never the landing
// page — and the deep links resolve to their real pages.
// Runs against the built app served by `vite preview` on :4180, or against
// E2E_URL when set (deployed URL) — so the same spec also covers the
// Vercel SPA-fallback layer: a deployed deep link must reach the app
// (vercel.json rewrite to /index.html) and then render its real page.
import { expect, test } from '@playwright/test';
import { collectErrors, expectClean } from './helpers';

test.describe('routing (D2)', () => {
  test('unknown route renders the 404 page, not the landing page', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/does-not-exist-xyz');
    await expect(page.getByTestId('not-found-page')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await expect(page.getByText('/does-not-exist-xyz')).toBeVisible();
    // The landing page must not leak in as a stand-in.
    await expect(page.getByTestId('hero')).toHaveCount(0);
    expect(page.url()).toContain('/does-not-exist-xyz');
    expectClean(c);
  });

  test('unknown nested route renders the 404 page too', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/jobs/lab-1/extra');
    await expect(page.getByTestId('not-found-page')).toBeVisible();
    await expect(page.getByTestId('hero')).toHaveCount(0);
    expectClean(c);
  });

  test('404 page links onward to real pages', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/does-not-exist-xyz');
    await expect(page.getByTestId('not-found-page')).toBeVisible();
    await page.getByRole('link', { name: 'Browse jobs' }).click();
    await expect(page.getByTestId('jobs-page')).toBeVisible();
    expect(page.url()).toContain('/jobs');
    expectClean(c);
  });

  test('/lab/16 renders the lab detail page for the job the attacks ran on', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/lab/16');
    await expect(page.getByTestId('lab-detail-page')).toBeVisible();
    await expect(page.getByTestId('lab-table')).toBeVisible();
    expect(page.url()).toContain('/lab/16');
    expectClean(c);
  });

  test('/lab/016 redirects to /lab/16; the old /lab/lab-01 is an honest 404', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/lab/016');
    await expect(page).toHaveURL(/\/lab\/16$/);
    await expect(page.getByTestId('lab-detail-page')).toBeVisible();
    await page.goto('/lab/lab-01');
    await expect(page.getByTestId('not-found-page')).toBeVisible();
    expectClean(c);
  });

  test('unknown lab id 404s honestly instead of borrowing the lab page', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/lab/lab-99');
    await expect(page.getByTestId('not-found-page')).toBeVisible();
    await expect(page.getByTestId('lab-detail-page')).toHaveCount(0);
    await expect(page.getByTestId('hero')).toHaveCount(0);
    expectClean(c);
  });

  test('/jobs/lab-1 renders the job detail page', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/jobs/lab-1');
    await expect(page.getByTestId('job-page')).toBeVisible();
    await expect(page.getByText('LAB sample job').first()).toBeVisible();
    expect(page.url()).toContain('/jobs/lab-1');
    expectClean(c);
  });

  test('/my-applications renders the My applications page', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/my-applications');
    await expect(page.getByTestId('me-page')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'My applications' })).toBeVisible();
    expect(page.url()).toContain('/my-applications');
    expectClean(c);
  });

  test('sidebar My applications tab lands on the app page, not the landing', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/jobs');
    await expect(page.getByTestId('jobs-page')).toBeVisible();
    await page.getByTestId('tab-me').first().click();
    await expect(page.getByTestId('me-page')).toBeVisible();
    await expect(page.getByTestId('hero')).toHaveCount(0);
    expectClean(c);
  });

  test('canonical routes still resolve (regression)', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/job/lab-1');
    await expect(page.getByTestId('job-page')).toBeVisible();
    await page.goto('/me');
    await expect(page.getByTestId('me-page')).toBeVisible();
    await page.goto('/lab');
    await expect(page.getByTestId('lab-page')).toBeVisible();
    await page.goto('/');
    await expect(page.getByTestId('hero')).toBeVisible();
    expectClean(c);
  });
});
