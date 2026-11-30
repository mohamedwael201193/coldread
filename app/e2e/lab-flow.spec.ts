// Full LAB chain (plan §8.9): apply cold -> reviewer commit/reveal/sign ->
// my applications -> withdraw -> crypto-shred. Each test is SELF-CONTAINED:
// Playwright gives every test a fresh browser context, so a test that needs
// an application applies first in its own context (the old serial-shared
// state assumption was wrong — the reviewer test timed out on an empty
// reviewer page, 2026-11-29). Also records every network request of the
// chain and proves no secret (recovery words, master) ever left the browser.
import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectClean, shot, type Collected } from './helpers';

const Q1 = 'Open on the workbench, hold two seconds, then cut to the hands. Keep every shot under three seconds and end on the finished film, not on a logo.';
const Q2 = 'ffmpeg\nDaVinci Resolve\nAudacity';
const NAME = 'Test Person';
const CONTACT = 'test-person@example.invalid';

let words: string[] = [];
const requests: string[] = [];
let collected: Collected;

/** Full LAB apply in this test's own context. Returns the application id. */
async function doApply(page: Page): Promise<string> {
  await page.goto('/apply/lab-1');
  await expect(page.getByTestId('apply-consent')).toBeVisible();
  for (const label of ['I am 18 or older.', 'One application per person for this job.', 'I read what is public and who sees what.']) {
    await page.getByLabel(label).check();
  }
  await page.getByRole('button', { name: 'Make my throwaway key' }).click();

  // Recovery words: read the 24 displayed words, answer the 3-word quiz.
  await expect(page.getByTestId('apply-words')).toBeVisible();
  const items = await page.locator('.cr-words li').allTextContents();
  expect(items.length).toBe(24);
  words = items.map((t) => t.trim().split(/\s+/).pop()!);
  expect(words.every((w) => /^[a-z]+$/.test(w))).toBe(true);
  const quizLabels = await page.locator('.cr-quiz label').allTextContents();
  for (let i = 0; i < quizLabels.length; i++) {
    const n = Number(quizLabels[i].replace(/[^0-9]/g, ''));
    await page.locator('.cr-quiz label').nth(i).locator('input').fill(words[n - 1]);
  }
  await page.getByRole('button', { name: 'Check my words' }).click();

  await expect(page.getByTestId('apply-fund')).toBeVisible();
  await expect(page.getByText('LAB demo keys (public BIP-39 test mnemonic)')).toBeVisible();
  await page.getByRole('button', { name: 'Write my application' }).click();

  await expect(page.getByTestId('apply-form')).toBeVisible();
  await page.locator('[data-testid="apply-form"] textarea').nth(0).fill(Q1);
  await page.locator('[data-testid="apply-form"] textarea').nth(1).fill(Q2);
  await page.getByLabel('Name', { exact: true }).fill(NAME);
  await page.getByLabel(/Contact \(email or handle/).fill(CONTACT);
  await page.getByRole('button', { name: 'Review my application' }).click();

  await expect(page.getByTestId('apply-review')).toBeVisible();
  await expect(page.getByText('never public unless you release after the shortlist')).toBeVisible();
  await shot(page, 'apply-review');
  await page.getByRole('button', { name: 'Seal and submit' }).click();

  // Sign-review sheet: read it, approve.
  await expect(page.getByText('Review your application')).toBeVisible();
  await expect(page.getByText(/sealed to 3 reviewers \(LAB demo keys\)/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Seal and issue LAB receipt' }).click();

  await expect(page.getByTestId('apply-receipt')).toBeVisible();
  const receiptText = await page.getByTestId('apply-receipt').innerText();
  const m = receiptText.match(/0x[0-9a-f]{64}/);
  expect(m, 'receipt carries an application id').toBeTruthy();
  expect(receiptText).toContain('Skills envelope');
  expect(receiptText).toContain('Identity ciphertext');
  await shot(page, 'apply-receipt');
  return m![0];
}

test.describe.serial('LAB chain', () => {
  // Crypto-heavy chain (ML-KEM seal + ML-DSA sign + big chunk loads, slow
  // on webkit): each test gets 5 minutes.
  test.setTimeout(300_000);
  test.beforeEach(async ({ page }) => {
    collected = collectErrors(page);
    page.on('request', (r) => requests.push(`${r.method()} ${r.url()} ${(r.postData() ?? '').slice(0, 500)}`));
  });
  test.afterEach(() => {
    expectClean(collected);
  });

  test('apply cold on the LAB job, seal and issue a receipt', async ({ page }) => {
    await doApply(page);
  });

  test('reviewer: two members commit, reveal, then sign the shortlist', async ({ page }) => {
    await doApply(page);
    await page.goto('/reviewer');
    await expect(page.getByTestId('reviewer-key')).toBeVisible();

    for (const member of [0, 1]) {
      await page.locator('[data-testid="reviewer-key"] select').selectOption(String(member));
      await page.getByRole('button', { name: 'Load demo reviewer key' }).click();
      await expect(page.getByTestId('reviewer-apps')).toBeVisible();
      await page.getByRole('button', { name: 'Decrypt skills envelopes' }).click();
      await expect(page.getByText(Q1.slice(0, 40))).toBeVisible();
      await expect(page.getByText('Identity ciphertext is never fetched by this view.')).toBeHidden();
      const inputs = page.locator('[data-testid="reviewer-apps"] input[type="number"]');
      expect(await inputs.count()).toBe(3);
      for (let i = 0; i < 3; i++) await inputs.nth(i).fill('8');
      await page.getByRole('button', { name: 'Commit my scores (blind)' }).click();
      await expect(page.getByText('Commit your scores (blind)')).toBeVisible();
      await page.getByRole('button', { name: 'Sign and send' }).click();
      await expect(page.getByText(new RegExp(`Scores committed \\(LAB, member ${member + 1}\\)`))).toBeVisible();
      await page.locator('.cr-commitrow', { hasText: `Member ${member + 1}` }).getByRole('button', { name: 'Reveal' }).click();
      await expect(page.getByText(`Member ${member + 1} revealed scores (LAB).`)).toBeVisible();
    }

    await page.getByRole('button', { name: 'Build and sign the shortlist' }).click();
    await expect(page.getByText('Signatures collected: 2 of 3 (k = 2).')).toBeVisible();
    const commitBtn = page.getByRole('button', { name: 'Commit shortlist on chain' });
    await expect(commitBtn).toBeDisabled();
    await expect(page.getByText('Disabled: the browser Reviewer is LAB only.')).toBeVisible();
    await shot(page, 'reviewer-shortlist');
  });

  test('my applications: receipt listed, backup found, release gated, withdraw + shred', async ({ page }) => {
    const appId = await doApply(page);
    await page.goto('/me');
    await expect(page.getByTestId('me-page')).toBeVisible();
    const card = page.locator('.cr-jobcard', { hasText: appId.slice(0, 18) });
    await expect(card).toBeVisible();
    await expect(card.getByText(/Job lab-1 · Applied ·/)).toBeVisible();
    // Release is honestly gated: no release link until Shortlisted.
    await expect(card.getByRole('link', { name: 'Release my name' })).toHaveCount(0);
    await expect(page.getByText(/Release appears only when an application is Shortlisted/)).toBeVisible();

    await card.getByRole('button', { name: 'Check my backup' }).click();
    await expect(page.getByText('Recovery words backup found in this browser’s encrypted vault.')).toBeVisible();
    await shot(page, 'me-applied');

    await card.getByRole('button', { name: 'Withdraw' }).click();
    await expect(page.getByText(/marked withdrawn locally/)).toBeVisible();
    await expect(card.getByText('Withdrawn')).toBeVisible();

    await card.getByRole('button', { name: 'Delete local secrets' }).click();
    await expect(page.getByText(/Local secrets deleted/)).toBeVisible();
    await expect(page.locator('.cr-jobcard', { hasText: appId.slice(0, 18) })).toHaveCount(0);
  });

  test('no secret left the browser during the whole chain', async ({ page }) => {
    await doApply(page);
    expect(words.length).toBe(24);
    expect(requests.length, 'the chain made network requests').toBeGreaterThan(0);
    const bad: string[] = [];
    // Whole-word matching: a substring check false-positives ("act" is a
    // recovery word and also sits inside "react-*.js" chunk URLs).
    // Static build assets (fonts, chunks) are our own files; their names are not user data.
    for (const r of requests.filter((x) => !new URL(x.split(' ')[1]).pathname.startsWith('/assets/'))) {
      for (const w of words) {
        if (new RegExp(`\\b${w}\\b`, 'i').test(r)) bad.push(`word ${w} in request: ${r.slice(0, 120)}`);
      }
    }
    expect(bad).toEqual([]);
    // Every request went to an expected host — nothing exfiltrated elsewhere.
    const allowed = new Set(['localhost:4180', 'coldread-api.vercel.app', 'coldread-api.onrender.com', 'evm-testnet.qore.host', new URL(process.env.E2E_URL ?? 'http://localhost:4180').host]);
    const hosts = [...new Set(requests.map((r) => new URL(r.split(' ')[1]).host))];
    for (const h of hosts) {
      expect(allowed.has(h), `unexpected request host: ${h}`).toBe(true);
    }
    // localStorage holds public records only — no recovery word anywhere.
    await page.goto('/me');
    const ls = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
    expect(Object.keys(ls).sort()).toEqual(['cr.lab-envelopes.v1', 'cr.my-applications.v1']);
    for (const [k, v] of Object.entries(ls)) {
      for (const w of words) {
        expect(String(v).toLowerCase(), `${k} contains word ${w}`).not.toMatch(new RegExp(`\\b${w}\\b`));
      }
    }
  });
});
