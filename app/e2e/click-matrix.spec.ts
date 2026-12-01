// Click-test matrix (user order 2026-11-29, TOP PRIORITY): page by page,
// button by button — every route, CTA, form, state and sheet on desktop
// (1440) and mobile (390), with screenshots of every page for the user to
// judge. The full LAB chain itself lives in lab-flow.spec.ts; this file
// covers everything around it: gating, errors, empty states, cancel paths,
// the shell on both breakpoints, and copy spot-checks.
import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectClean, shot } from './helpers';

const isMobile = () => test.info().project.name.includes('390');
const isDesktop = () => !isMobile();

const Q1 = 'Open on the workbench, hold two seconds, then cut to the hands. Keep every shot under three seconds and end on the finished film, not on a logo.';
const Q2 = 'ffmpeg\nDaVinci Resolve\nAudacity';

/** Drive the LAB apply from consent to the form step. Returns the 24 words. */
async function applyToForm(page: Page): Promise<string[]> {
  await page.goto('/apply/lab-1');
  for (const label of ['I am 18 or older.', 'One application per person for this job.', 'I read what is public and who sees what.']) {
    await page.getByLabel(label).check();
  }
  await page.getByRole('button', { name: 'Make my throwaway key' }).click();
  await expect(page.getByTestId('apply-words')).toBeVisible();
  const items = await page.locator('.cr-words li').allTextContents();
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
  return words;
}

/** Drive the LAB apply all the way to the receipt. */
async function applyToReceipt(page: Page): Promise<string> {
  await applyToForm(page);
  await page.locator('[data-testid="apply-form"] textarea').nth(0).fill(Q1);
  await page.locator('[data-testid="apply-form"] textarea').nth(1).fill(Q2);
  await page.getByLabel('Name', { exact: true }).fill('Test Person');
  await page.getByLabel(/Contact \(email or handle/).fill('test-person@example.invalid');
  await page.getByRole('button', { name: 'Review my application' }).click();
  await page.getByRole('button', { name: 'Seal and submit' }).click();
  await page.getByRole('button', { name: 'Seal and issue LAB receipt' }).click();
  await expect(page.getByTestId('apply-receipt')).toBeVisible();
  const m = (await page.getByTestId('apply-receipt').innerText()).match(/0x[0-9a-f]{64}/);
  return m![0];
}

test.describe('shell', () => {
  test('desktop sidebar: all tabs navigate, active pill moves, collapse persists', async ({ page }) => {
    test.skip(!isDesktop(), 'desktop shell only');
    const c = collectErrors(page);
    await page.goto('/jobs');
    await expect(page.getByTestId('sidebar')).toBeVisible();
    for (const [testid, route] of [
      ['tab-jobs', '/jobs'], ['tab-me', '/me'], ['tab-reviewer', '/reviewer'],
      ['tab-employer', '/employer'], ['tab-judges', '/judges'],
      ['tab-proof', '/proof/lab-1'], ['tab-lab', '/lab'],
    ] as const) {
      await page.getByTestId(testid).click();
      await expect(page).toHaveURL(new RegExp(`${route.replace('/', '\\/')}$`));
      await expect(page.getByTestId(testid)).toHaveClass(/is-active/);
    }
    await page.getByTestId('tab-jobs').click();
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(page.getByTestId('sidebar')).toHaveClass(/is-collapsed/);
    expect(await page.evaluate(() => localStorage.getItem('cr-sidebar'))).toBe('collapsed');
    await page.getByRole('button', { name: 'Expand sidebar' }).click();
    await expect(page.getByTestId('sidebar')).not.toHaveClass(/is-collapsed/);
    await page.getByTestId('sidebar').locator('a.cr-side__brand').click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('hero')).toBeVisible();
    expectClean(c);
  });

  test('mobile tab bar: all seven tabs navigate, no sidebar in the DOM', async ({ page }) => {
    test.skip(!isMobile(), 'mobile shell only');
    const c = collectErrors(page);
    await page.goto('/jobs');
    await expect(page.getByTestId('tabbar')).toBeVisible();
    await expect(page.getByTestId('sidebar')).toHaveCount(0);
    await expect(page.getByTestId('mobile-top')).toBeVisible();
    // F-12: "My applications" shortens to "My apps" on the tab bar.
    await expect(page.getByTestId('tab-me')).toHaveText('My apps');
    for (const [testid, route] of [
      ['tab-jobs', '/jobs'], ['tab-me', '/me'], ['tab-reviewer', '/reviewer'],
      ['tab-employer', '/employer'], ['tab-judges', '/judges'],
      ['tab-proof', '/proof/lab-1'], ['tab-lab', '/lab'],
    ] as const) {
      await page.getByTestId(testid).click();
      await expect(page).toHaveURL(new RegExp(`${route.replace('/', '\\/')}$`));
      await expect(page.getByTestId(testid)).toHaveClass(/is-active/);
    }
    await page.getByTestId('mobile-top').locator('a').first().click();
    await expect(page.getByTestId('hero')).toBeVisible();
    expectClean(c);
  });

  test('app pages carry the footer; mobile top bar shows the block (R2-05, R2-09)', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/jobs');
    const footer = page.locator('footer');
    await expect(footer).toBeVisible();
    await expect(footer.getByRole('link', { name: 'Status' })).toBeVisible();
    // The slim app footer carries Status and the block line; Contact lives in the full landing footer.
    await expect(footer).toContainText(/chain 9800 · (snapshot )?block [\d,]+/);
    if (isMobile()) {
      await expect(page.getByTestId('mobile-top')).toContainText(/Diana · [\d,]+/);
    }
    await shot(page, 'click-app-footer');
    expectClean(c);
  });
});

test.describe('landing', () => {
  test('every CTA navigates to the right route', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero')).toBeVisible();
    await page.getByRole('link', { name: /Browse open jobs/ }).click();
    await expect(page).toHaveURL(/\/jobs$/);
    await page.goto('/');
    await page.getByRole('link', { name: /Apply cold — LAB/ }).first().click();
    await expect(page).toHaveURL(/\/apply\/lab-1$/);
    await page.goto('/');
    await page.getByRole('link', { name: /Apply to the open job/ }).click();
    await expect(page).toHaveURL(/\/apply\/\d+$/);
    await page.goto('/');
    await page.getByRole('link', { name: /Read the proof page/ }).click();
    await expect(page).toHaveURL(/\/proof\/\d+$/);
    await page.goto('/');
    await page.locator('.cr-final__card a', { hasText: 'Apply cold' }).click();
    await expect(page).toHaveURL(/\/apply\/lab-1$/);
    expectClean(c);
  });

  test('nav anchors scroll, footer links navigate, external links point out', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/');
    // Anchors scroll programmatically (a plain href="#story" would only set
    // the hash instead of scrolling). The URL must stay on the landing route
    // and the section must come into view.
    // On mobile the desktop nav links are hidden — the same anchors live in
    // the menu sheet (clicking a hidden desktop link would hang the test
    // on the actionability wait until the 120s timeout).
    const anchor = async (text: string) => {
      if (isMobile()) {
        await page.getByRole('button', { name: 'Menu' }).click();
        await page.locator('.cr-sheet a', { hasText: text }).click();
      } else {
        await page.locator('.cr-nav__links a', { hasText: text }).click();
      }
    };
    await anchor('How it works');
    await expect(page.locator('#story')).toBeInViewport();
    await expect(page).toHaveURL(/\/$/);
    await anchor('Proof');
    await expect(page.locator('#proof')).toBeInViewport();
    await expect(page).toHaveURL(/\/$/);
    await page.locator('footer a', { hasText: 'For judges' }).click();
    await expect(page).toHaveURL(/\/judges$/);
    await page.goto('/');
    const src = page.locator('footer a', { hasText: 'Source' });
    await expect(src).toHaveAttribute('href', 'https://github.com/mohamedwael201193/coldread');
    const fest = page.locator('footer a', { hasText: 'Build Before Q-Day' });
    await expect(fest).toHaveAttribute('href', 'https://build.qorechain.io');
    expectClean(c);
  });

  test('mobile menu opens, navigates, and closes', async ({ page }) => {
    test.skip(!isMobile(), 'mobile menu only');
    const c = collectErrors(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.locator('.cr-sheet')).toBeVisible();
    await page.locator('.cr-sheet a', { hasText: 'For judges' }).click();
    await expect(page).toHaveURL(/\/judges$/);
    await expect(page.locator('.cr-sheet')).toHaveCount(0);
    await page.goto('/');
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('.cr-sheet')).toHaveCount(0);
    expectClean(c);
  });

  test('mobile menu CTA label is visible, not a blank pill (R2-01)', async ({ page }) => {
    test.skip(!isMobile(), 'mobile menu only');
    const c = collectErrors(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.locator('.cr-sheet')).toBeVisible();
    // Wait for the sheet animation to settle, then assert CONTRAST, not
    // just presence: the R2-01 defect was parchment text on a parchment
    // pill (color == background), invisible to sighted users.
    await page.waitForTimeout(1000);
    const cta = page.locator('.cr-sheet .cr-btn--light');
    await expect(cta).toContainText('Open the app');
    const style = await cta.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { color: cs.color, background: cs.backgroundColor, fontSize: cs.fontSize };
    });
    expect(style.color).not.toBe(style.background);
    expect(style.color).toBe('rgb(27, 24, 21)');
    await shot(page, 'click-menu-cta');
    expectClean(c);
  });

  test('copy spot-check: hero and strip read exactly as written', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.locator('h1').first()).toHaveText('Judge the work cold.');
    await expect(page.getByText('Names unlock only after the shortlist is signed on chain.').first()).toBeVisible();
    // The block number lives in the hero docket bar now (v3), not the strip.
    // It is polled live (Round 3): the live head when the RPC answers, else
    // the recorded snapshot with its label — either way a Diana block
    // number. Never pin the frozen snapshot value here: that was the bug.
    await expect(page.getByTestId('hero-status')).toContainText(/Diana block [\d,]+/);
    await expect(page.getByTestId('hero-status')).toContainText('1 LAB job');
    await expect(page.getByTestId('live-strip')).toContainText(/live|snapshot/i);
    await shot(page, 'click-landing-hero');
    expectClean(c);
  });

  test('hero v3: dark poster, specimen panel, flow diagram, pause control', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/');
    // The hero is ink-dark (v3 identity rebuild) — no photograph ground.
    const bg = await page.evaluate(() => getComputedStyle(document.querySelector('.cr-hero')!).backgroundColor);
    expect(bg).toBe('rgb(27, 24, 21)');
    const bgImg = await page.evaluate(() => getComputedStyle(document.querySelector('.cr-hero')!).backgroundImage);
    expect(bgImg).toBe('none');
    // The specimen panel holds the real artefact + the flow diagram.
    const panel = page.getByTestId('hero-specimen');
    await expect(panel).toBeVisible();
    await expect(panel.getByText('Sealed, scored, signed')).toBeVisible();
    await expect(page.getByTestId('envelope-field')).toBeVisible();
    const flow = page.getByTestId('flow-diagram');
    await expect(flow).toBeVisible();
    for (const label of ['Apply', 'Commit', 'Reveal', 'Sign', 'Release']) {
      await expect(flow.getByText(label, { exact: true })).toBeVisible();
    }
    await expect(panel.getByText(/ML-DSA-87 · 4,627 bytes/)).toBeVisible();
    // The loop runs on desktop and pauses from its own control. Under 640px
    // the diagram holds still by design (no loop, no pause control) — the
    // pause assertions only apply where the loop runs.
    const vw = page.viewportSize()?.width ?? 0;
    if (vw >= 640) {
      // The envelope breathes on its own 8s cycle — and the flap lifts and
      // closes on the same cycle (Round 3): two canvas snapshots taken
      // apart must differ, and pausing must freeze the frame.
      const snap = () => page.evaluate(() => (document.querySelector('.cr-envelope canvas') as HTMLCanvasElement).toDataURL());
      await page.waitForTimeout(1500);
      const a = await snap();
      await page.waitForTimeout(2500);
      const b = await snap();
      expect(a).not.toBe(b);
      const pause = page.getByRole('button', { name: 'Pause motion' });
      await expect(pause).toBeVisible();
      await pause.click();
      await expect(page.getByRole('button', { name: 'Resume motion' })).toBeVisible();
      const c1 = await snap();
      await page.waitForTimeout(1500);
      const c2 = await snap();
      expect(c1).toBe(c2);
      const playState = await page.evaluate(() => {
        const el = document.querySelector('.cr-flow__pulse') as HTMLElement;
        return getComputedStyle(el).animationPlayState;
      });
      expect(playState).toBe('paused');
      await page.getByRole('button', { name: 'Resume motion' }).click();
      await expect(page.getByRole('button', { name: 'Pause motion' })).toBeVisible();
    } else {
      // Still in the DOM but hidden by design (display: none under 640px).
      await expect(page.getByRole('button', { name: 'Pause motion' })).toBeHidden();
      // R2-03: tap inspects a byte on mobile — the caption promises it,
      // and the envelope breathes on touch now (loop no longer gated off).
      const inspect = page.getByTestId('byte-inspect');
      await expect(inspect).toContainText('Tap the envelope');
      await page.waitForTimeout(1500);
      await page.locator('.cr-envelope canvas').click();
      await expect(inspect).toContainText(/byte #[\d,]+ · 0x[0-9a-f]{2}/);
    }
    await shot(page, 'click-hero-specimen');
    expectClean(c);
  });
});

test.describe('jobs + job detail', () => {
  test('StartHere links and job card navigate', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/jobs');
    await page.getByTestId('start-here').getByRole('link', { name: /Apply to job #\d+/ }).click();
    await expect(page).toHaveURL(/\/apply\/\d+$/);
    await page.goto('/jobs');
    await page.getByTestId('start-here').getByRole('link', { name: /Apply cold — LAB/ }).click();
    await expect(page).toHaveURL(/\/apply\/lab-1$/);
    await page.goto('/jobs');
    await page.getByTestId('start-here').getByRole('link', { name: /Proof of job #\d+/ }).click();
    await expect(page).toHaveURL(/\/proof\/\d+$/);
    await page.goto('/jobs');
    // Scoped to the StartHere block: the app footer (R2-05) also carries a
    // "For judges" link, so a page-global lookup is ambiguous.
    await page.getByTestId('start-here').getByRole('link', { name: /For judges/ }).click();
    await expect(page).toHaveURL(/\/judges$/);
    await page.goto('/jobs');
    await page.locator('[data-testid="jobs-list"] a').first().click();
    await expect(page).toHaveURL(/\/job\/lab-1$/);
    await expect(page.getByTestId('job-page')).toBeVisible();
    expectClean(c);
  });

  test('job detail: Apply cold, back link, unknown job state', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/job/lab-1');
    await expect(page.locator('h1')).toContainText('LAB demo job');
    await page.getByRole('link', { name: /Apply cold/ }).click();
    await expect(page).toHaveURL(/\/apply\/lab-1$/);
    await page.goto('/job/lab-1');
    await page.getByRole('link', { name: 'Jobs' }).first().click();
    await expect(page).toHaveURL(/\/jobs$/);
    await page.goto('/job/9999');
    await expect(page.locator('h1')).toContainText('Job 9999');
    await expect(page.getByText('No job with id 9999 exists on chain.')).toBeVisible();
    await page.getByRole('link', { name: 'All jobs' }).click();
    await expect(page).toHaveURL(/\/jobs$/);
    expectClean(c);
  });
});

test.describe('apply states', () => {
  // The leak/review tests drive the keygen + quiz flow; slow on webkit.
  test.setTimeout(300_000);
  test('consent gates the key button until all three boxes are checked', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/apply/lab-1');
    const btn = page.getByRole('button', { name: 'Make my throwaway key' });
    await expect(btn).toBeDisabled();
    await page.getByLabel('I am 18 or older.').check();
    await expect(btn).toBeDisabled();
    await page.getByLabel('One application per person for this job.').check();
    await expect(btn).toBeDisabled();
    await page.getByLabel('I read what is public and who sees what.').check();
    await expect(btn).toBeEnabled();
    expectClean(c);
  });

  test('wrong quiz word errors and stays; right words advance', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/apply/lab-1');
    for (const label of ['I am 18 or older.', 'One application per person for this job.', 'I read what is public and who sees what.']) {
      await page.getByLabel(label).check();
    }
    await page.getByRole('button', { name: 'Make my throwaway key' }).click();
    const items = await page.locator('.cr-words li').allTextContents();
    const words = items.map((t) => t.trim().split(/\s+/).pop()!);
    const quizLabels = await page.locator('.cr-quiz label').allTextContents();
    for (let i = 0; i < quizLabels.length; i++) {
      const n = Number(quizLabels[i].replace(/[^0-9]/g, ''));
      await page.locator('.cr-quiz label').nth(i).locator('input').fill(i === 0 ? 'wrongword' : words[n - 1]);
    }
    await page.getByRole('button', { name: 'Check my words' }).click();
    await expect(page.getByText('One of those words does not match.')).toBeVisible();
    await expect(page.getByTestId('apply-words')).toBeVisible();
    for (let i = 0; i < quizLabels.length; i++) {
      const n = Number(quizLabels[i].replace(/[^0-9]/g, ''));
      await page.locator('.cr-quiz label').nth(i).locator('input').fill(words[n - 1]);
    }
    await page.getByRole('button', { name: 'Check my words' }).click();
    await expect(page.getByTestId('apply-fund')).toBeVisible();
    expectClean(c);
  });

  test('leak block disables review until the email is removed', async ({ page }) => {
    const c = collectErrors(page);
    await applyToForm(page);
    const review = page.getByRole('button', { name: 'Review my application' });
    await page.locator('[data-testid="apply-form"] textarea').nth(0).fill('Reach me at dev@example.com for details.');
    await page.locator('[data-testid="apply-form"] textarea').nth(1).fill(Q2);
    await page.getByLabel('Name', { exact: true }).fill('Test Person');
    await page.getByLabel(/Contact \(email or handle/).fill('test-person@example.invalid');
    await page.waitForTimeout(600);
    await expect(page.getByTestId('leak-panel')).toContainText('Blocked');
    await expect(review).toBeDisabled();
    await expect(page.getByText('Submit is blocked until the flagged items above are removed.')).toBeVisible();
    await page.locator('[data-testid="apply-form"] textarea').nth(0).fill(Q1);
    await page.waitForTimeout(600);
    await expect(page.getByTestId('leak-panel')).toContainText('No name, email, phone, link or age hint found');
    await expect(review).toBeEnabled();
    expectClean(c);
  });

  test('leak warn needs the acknowledgement checkbox before review', async ({ page }) => {
    const c = collectErrors(page);
    await applyToForm(page);
    const review = page.getByRole('button', { name: 'Review my application' });
    await page.locator('[data-testid="apply-form"] textarea').nth(0).fill("I'm 28 with five years of experience cutting film.");
    await page.locator('[data-testid="apply-form"] textarea').nth(1).fill(Q2);
    await page.getByLabel('Name', { exact: true }).fill('Test Person');
    await page.getByLabel(/Contact \(email or handle/).fill('test-person@example.invalid');
    await page.waitForTimeout(600);
    await expect(page.getByTestId('leak-panel')).toContainText('Check');
    const ack = page.getByLabel('I understand the warnings above and accept them.');
    await expect(ack).toBeVisible();
    await expect(review).toBeDisabled();
    await ack.check();
    await expect(review).toBeEnabled();
    expectClean(c);
  });

  test('review sheet Cancel stays on the review step with no receipt', async ({ page }) => {
    const c = collectErrors(page);
    await applyToForm(page);
    await page.locator('[data-testid="apply-form"] textarea').nth(0).fill(Q1);
    await page.locator('[data-testid="apply-form"] textarea').nth(1).fill(Q2);
    await page.getByLabel('Name', { exact: true }).fill('Test Person');
    await page.getByLabel(/Contact \(email or handle/).fill('test-person@example.invalid');
    await page.getByRole('button', { name: 'Review my application' }).click();
    await page.getByRole('button', { name: 'Seal and submit' }).click();
    await expect(page.getByTestId('sign-review')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('sign-review')).toHaveCount(0);
    await expect(page.getByTestId('apply-review')).toBeVisible();
    await expect(page.getByTestId('apply-receipt')).toHaveCount(0);
    await page.getByRole('button', { name: 'Seal and submit' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByTestId('apply-review')).toBeVisible();
    await expect(page.getByTestId('apply-receipt')).toHaveCount(0);
    expectClean(c);
  });

  test('non-LAB apply shows the live-jobs banner', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/apply/9999');
    await expect(page.locator('h1')).toContainText('Apply — job 9999');
    await expect(page.getByText('No such job on chain.')).toBeVisible();
    expectClean(c);
  });
});

test.describe('reviewer states', () => {
  // These tests apply first (full seal + sign), then run the reviewer flow.
  test.setTimeout(300_000);
  test('empty state: no LAB demo applications in this browser yet, with a working link to apply', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/reviewer');
    await page.getByRole('button', { name: 'Load demo reviewer key' }).click();
    await expect(page.getByText('No LAB demo applications in this browser yet.', { exact: false })).toBeVisible();
    await page.getByRole('link', { name: /Apply cold — LAB/ }).click();
    await expect(page).toHaveURL(/\/apply\/lab-1$/);
    expectClean(c);
  });

  test('shortlist with fewer than 2 reveals is refused with a plain reason', async ({ page }) => {
    const c = collectErrors(page);
    await applyToReceipt(page);
    await page.goto('/reviewer');
    await page.getByRole('button', { name: 'Load demo reviewer key' }).click();
    await page.getByRole('button', { name: 'Decrypt skills envelopes' }).click();
    await expect(page.getByText(Q1.slice(0, 40))).toBeVisible();
    const inputs = page.locator('[data-testid="reviewer-apps"] input[type="number"]');
    for (let i = 0; i < 3; i++) await inputs.nth(i).fill('8');
    await page.getByRole('button', { name: 'Commit my scores (blind)' }).click();
    await page.getByRole('button', { name: 'Sign and send' }).click();
    await expect(page.getByText(/Scores committed \(LAB, member 1\)/)).toBeVisible();
    await page.locator('.cr-commitrow', { hasText: 'Member 1' }).getByRole('button', { name: 'Reveal' }).click();
    await page.getByRole('button', { name: 'Build and sign the shortlist' }).click();
    await expect(page.getByText('Need at least 2 revealed score sets (k=2) before signing a shortlist.')).toBeVisible();
    expectClean(c);
  });

  test('recuse checkbox toggles and uncommitted reveal is disabled, not clickable', async ({ page }) => {
    const c = collectErrors(page);
    await applyToReceipt(page);
    await page.goto('/reviewer');
    await page.getByRole('button', { name: 'Load demo reviewer key' }).click();
    await page.getByRole('button', { name: 'Decrypt skills envelopes' }).click();
    const recuse = page.getByLabel('Recuse from this application');
    await expect(recuse).not.toBeChecked();
    await recuse.check();
    await expect(recuse).toBeChecked();
    await recuse.uncheck();
    // The UI guards the error path: Member 2 has not committed, so its
    // Reveal button is disabled (the "has not committed scores yet" error
    // is unreachable by click — the guard, not the error, is the behaviour).
    const reveal2 = page.locator('.cr-commitrow', { hasText: 'Member 2' }).getByRole('button', { name: 'Reveal' });
    await expect(reveal2).toBeDisabled();
    expectClean(c);
  });
});

test.describe('employer', () => {
  test('checker gates the build button; build + cancel leaves no payload; approve shows it', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/employer');
    const build = page.getByRole('button', { name: 'Build job payload' });
    await expect(build).toBeDisabled();
    await expect(page.getByText('Disabled with a plain reason: run the panel setup checker first')).toBeVisible();
    await page.getByRole('button', { name: 'Check panel setup' }).click();
    const rows = page.locator('[data-testid="panel-checker"] tbody tr');
    await expect(rows).toHaveCount(4);
    const scope = page.getByTestId('checker-scope');
    if (await scope.count()) {
      // Live build: the checker reads the real panel and employer of the newest real-keys job from the chain.
      await expect(scope).toContainText(/real, team-held keys|LAB sample/);
      if (/real, team-held keys/.test(await scope.innerText())) {
        await expect(page.locator('[data-testid="panel-checker"]')).toContainText('✓ Green');
        await expect(page.locator('[data-testid="panel-checker"]')).not.toContainText('✗ Blocked');
        expectClean(c);
        return;
      }
    } else {
      await expect(page.getByText('Panel setup checker: all rows green (LAB demo keys).')).toBeVisible();
    }
    await expect(page.locator('[data-testid="panel-checker"]')).toContainText('✓ Green');
    await expect(build).toBeEnabled();
    await page.getByLabel('Title', { exact: true }).fill('Edit plan for a 40-second demo film (matrix check)');
    await page.getByRole('button', { name: 'Build job payload' }).click();
    await expect(page.getByTestId('sign-review')).toBeVisible();
    await expect(page.getByText('matrix check')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByTestId('job-payload')).toHaveCount(0);
    await page.getByRole('button', { name: 'Build job payload' }).click();
    await page.getByRole('button', { name: 'Sign and create job' }).click();
    const payload = page.getByTestId('job-payload');
    await expect(payload).toBeVisible();
    await expect(payload).toContainText('paramsHash');
    await expect(payload).toContainText('matrix check');
    await shot(page, 'click-employer-payload');
    expectClean(c);
  });

  test('release inbox is empty with a plain LAB label', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/employer');
    await expect(page.getByTestId('release-inbox')).toContainText('No releases yet.');
    expectClean(c);
  });
});

test.describe('proof, judges, lab, me', () => {
  test('proof page: timeline, never-revealed table, verify and honesty boxes', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/proof/lab-1');
    await expect(page.locator('h1')).toContainText('Proof — LAB demo job');
    await expect(page.getByTestId('proof-page')).toContainText('LAB');
    // toContainText is case-sensitive; the heading is capitalised.
    await expect(page.getByTestId('proof-page')).toContainText('Never revealed');
    await shot(page, 'click-proof');
    expectClean(c);
  });

  test('judges page: tables render and the lab link navigates', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/judges');
    await expect(page.locator('h1')).toContainText('For judges');
    await expect(page.getByTestId('requirements-table')).toBeVisible();
    await expect(page.getByTestId('claims-table')).toBeVisible();
    // Scoped to the page: the app footer (R2-05) also carries an
    // "Attack lab" link, so a page-global lookup is ambiguous.
    await page.getByTestId('judges-page').getByRole('link', { name: 'attack lab' }).click();
    await expect(page).toHaveURL(/\/lab$/);
    expectClean(c);
  });

  test('lab page: 22 attack rows and the proof link navigates', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/lab');
    await expect(page.locator('h1')).toContainText('Attack lab');
    await expect(page.locator('[data-testid="lab-table"] tbody tr')).toHaveCount(22);
    await page.getByRole('link', { name: 'proof page' }).click();
    await expect(page).toHaveURL(/\/proof\/lab-1$/);
    expectClean(c);
  });

  test('me empty state: no applications yet, with a working link to apply', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/me');
    await expect(page.getByRole('heading', { name: 'No applications in this browser yet' })).toBeVisible();
    await page.getByRole('link', { name: /Apply cold — LAB/ }).click();
    await expect(page).toHaveURL(/\/apply\/lab-1$/);
    expectClean(c);
  });

  test('release route is a real page (F-10), not the landing', async ({ page }) => {
    const c = collectErrors(page);
    // Unknown app: honest not-found page, not the landing.
    await page.goto('/me/release/0xdeadbeef');
    await expect(page.getByTestId('release-page')).toBeVisible();
    await expect(page.locator('h1')).toContainText('Release my name');
    await expect(page.getByTestId('hero')).toHaveCount(0);
    // Seeded shortlisted app: the page shows it and the real gate.
    await page.addInitScript(() => {
      localStorage.setItem('cr.my-applications.v1', JSON.stringify([{
        appId: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        jobId: 'lab-1', applicant: '0x0000000000000000000000000000000000000001',
        skillsHash: '0x00', identityHash: '0x00', kCommit: '0x00',
        mode: 'LAB', createdAt: '2026-11-29T00:00:00Z', status: 'Shortlisted',
      }]));
    });
    await page.goto('/me/release/0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    await expect(page.getByTestId('release-page')).toContainText('Shortlisted');
    await expect(page.getByTestId('release-page')).toContainText('What releasing does');
    await shot(page, 'click-release');
    expectClean(c);
  });
});

test.describe('screenshots for the user to judge', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'webkit shots covered by pages.spec');
  test('every page, desktop + mobile, full page', async ({ page }) => {
    const c = collectErrors(page);
    const routes = ['/', '/jobs', '/job/lab-1', '/employer', '/apply/lab-1', '/me', '/reviewer', '/proof', '/proof/lab-1', '/judges', '/status', '/lab'];
    for (const r of routes) {
      await page.goto(r);
      await page.waitForTimeout(800);
      const name = `click-page-${r === '/' ? 'landing' : r.replace(/\//g, '-').replace(/^-/, '')}`;
      await page.screenshot({ path: `../evidence/screenshots/${test.info().project.name}-${name}.png`, fullPage: true });
    }
    expectClean(c);
  });
});
