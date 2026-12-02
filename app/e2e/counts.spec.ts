// Round 5, Fixes 2–3 (Builder 2): the /jobs START HERE counter and the
// LAB application counts must read the SAME local store the apply flow
// writes — a sealed application moves the counter, and the counts are
// labelled local / LAB, never presented as on-chain.
import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectClean, shot, type Collected } from './helpers';

const Q1 = 'Open on the workbench, hold two seconds, then cut to the hands. Keep every shot under three seconds and end on the finished film, not on a logo.';
const Q2 = 'ffmpeg\nDaVinci Resolve\nAudacity';
const NAME = 'Test Person';
const CONTACT = 'test-person@example.invalid';

/** Full LAB apply in this test's own context (mirrors lab-flow.spec.ts). */
async function doApply(page: Page): Promise<string> {
  await page.goto('/apply/lab-1');
  await expect(page.getByTestId('apply-consent')).toBeVisible();
  for (const label of ['I am 18 or older.', 'One application per person for this job.', 'I read what is public and who sees what.']) {
    await page.getByLabel(label).check();
  }
  await page.getByRole('button', { name: 'Make my throwaway key' }).click();

  await expect(page.getByTestId('apply-words')).toBeVisible();
  const items = await page.locator('.cr-words li').allTextContents();
  expect(items.length).toBe(24);
  const words = items.map((t) => t.trim().split(/\s+/).pop()!);
  const quizLabels = await page.locator('.cr-quiz label').allTextContents();
  for (let i = 0; i < quizLabels.length; i++) {
    const n = Number(quizLabels[i].replace(/[^0-9]/g, ''));
    await page.locator('.cr-quiz label').nth(i).locator('input').fill(words[n - 1]);
  }
  await page.getByRole('button', { name: 'Check my words' }).click();

  await expect(page.getByTestId('apply-fund')).toBeVisible();
  await page.getByRole('button', { name: 'Write my application' }).click();

  await expect(page.getByTestId('apply-form')).toBeVisible();
  await page.locator('[data-testid="apply-form"] textarea').nth(0).fill(Q1);
  await page.locator('[data-testid="apply-form"] textarea').nth(1).fill(Q2);
  await page.getByLabel('Name', { exact: true }).fill(NAME);
  await page.getByLabel(/Contact \(email or handle/).fill(CONTACT);
  await page.getByRole('button', { name: 'Review my application' }).click();

  await expect(page.getByTestId('apply-review')).toBeVisible();
  await page.getByRole('button', { name: 'Seal and submit' }).click();

  await expect(page.getByText('Review your application')).toBeVisible();
  await page.getByRole('button', { name: 'Seal and issue LAB receipt' }).click();

  await expect(page.getByTestId('apply-receipt')).toBeVisible();
  const receiptText = await page.getByTestId('apply-receipt').innerText();
  const m = receiptText.match(/0x[0-9a-f]{64}/);
  expect(m, 'receipt carries an application id').toBeTruthy();
  return m![0];
}

test.describe.serial('application counts', () => {
  test.setTimeout(300_000);
  let collected: Collected;
  test.beforeEach(async ({ page }) => {
    collected = collectErrors(page);
  });
  test.afterEach(() => {
    expectClean(collected);
  });

  test('fresh browser: progress 0 of 3, LAB counts read 0 local', async ({ page }) => {
    await page.goto('/jobs');
    const start = page.getByTestId('start-here');
    await expect(start).toContainText('0 OF 3 DONE');
    const card = page.locator('[data-testid="jobs-list"] .cr-jobcard', { hasText: 'LAB sample job — 40-second film' });
    await expect(card).toContainText('0 on-chain applications');
    await expect(card).toContainText('0 local applications (LAB, not on chain yet)');

    await page.goto('/');
    await expect(page.getByTestId('hero-status')).toContainText('0 local applications (LAB, not on chain)');
    // The strip still says there are no LIVE applications — that stays true.
    await expect(page.getByTestId('live-strip')).toContainText(/live jobs, \d+ applications? on chain/);
  });

  test('after a sealed apply: progress 1 of 3, LAB count 1 local, then 3 of 3', async ({ page }) => {
    await doApply(page);

    await page.goto('/jobs');
    const start = page.getByTestId('start-here');
    await expect(start).toContainText('1 OF 3 DONE');
    await expect(start).toContainText('Done — application sealed in this browser');
    const card = page.locator('[data-testid="jobs-list"] .cr-jobcard', { hasText: 'LAB sample job — 40-second film' });
    // On-chain stays 0 (contract not deployed); the local application is
    // counted separately and labelled LAB — never folded into the on-chain
    // number.
    await expect(card).toContainText('0 on-chain applications');
    await expect(card).toContainText('1 local application (LAB, not on chain yet)');
    await shot(page, 'counts-jobs-after-apply');

    await page.goto('/');
    await expect(page.getByTestId('hero-status')).toContainText('1 local application (LAB, not on chain)');
    await expect(page.getByTestId('live-strip')).toContainText('You have 1 local application sealed in this browser — LAB, not on chain yet');
    await shot(page, 'counts-home-after-apply');

    await page.goto('/proof/lab-1');
    await expect(page.getByTestId('proof-page')).toBeVisible();
    await page.goto('/jobs');
    await expect(page.getByTestId('start-here')).toContainText('2 OF 3 DONE');

    await page.goto('/judges');
    await expect(page.getByTestId('judges-page')).toBeVisible();
    await page.goto('/jobs');
    await expect(page.getByTestId('start-here')).toContainText('3 OF 3 DONE');
    await shot(page, 'counts-jobs-3-of-3');
  });
});
