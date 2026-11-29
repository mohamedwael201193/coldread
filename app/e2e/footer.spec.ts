// Footer anchoring + hero pill legibility (round 6, Builder 3).
//
// R6 finding 3: on SHORT app pages the footer sat flush at the viewport
// bottom, but the page content sat at the top of a stretched <main>, so a
// big empty cream slab sat between the last content and the footer
// (measured on HEAD at 1920x1080: ~420px on the 404 page, ~190px on
// /proof, ~65px on /jobs). The slab is the empty main, not a gap between
// main and footer — so the fix centres the short page's content in the
// available main space (margin-block: auto on .cr-page inside a flex
// .cr-main), which splits the slack evenly above/below the content
// instead of leaving it all above the footer. Long pages are untouched:
// with no free space the auto margins collapse to 0.
// This spec FAILS on HEAD (content glued to the top, all slack below it)
// and PASSES on the fix.
//
// R6 finding 4: the hero envelope strip (.cr-hero__under) looked like an
// empty dashed box. Root cause, measured on HEAD: the ILLUSTRATION tag
// inherits the light-theme tag colour #3A352F with no dark-panel override,
// so its label is ~1.5:1 against the dark panel — invisible — while the
// status line itself is faint muted grey. The fix gives the strip legible
// dark-panel colours. This spec asserts the tag text actually contrasts
// with the strip background (>= 3:1) — it FAILS on HEAD and PASSES on
// the fix. The strip's words are unchanged (see hero.spec.ts D4).
import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectClean } from './helpers';

const SHORT_PAGES: [string, string][] = [
  ['/does-not-exist-xyz', 'not-found-page'],
  ['/proof', 'proof-index'],
  ['/jobs', 'jobs-page'],
];

function luminance(r: number, g: number, b: number): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(rgbA: string, rgbB: string): number {
  const parse = (s: string) => {
    const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!m) throw new Error(`cannot parse colour ${s}`);
    return [Number(m[1]), Number(m[2]), Number(m[3])] as const;
  };
  const l1 = luminance(...parse(rgbA));
  const l2 = luminance(...parse(rgbB));
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

async function checkShortPage(page: Page, route: string, testid: string) {
  const c = collectErrors(page);
  await page.goto(route);
  await expect(page.getByTestId(testid)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);

  // Footer flush: at max scroll the footer bottom meets the viewport
  // bottom, minus the shell's bottom padding — on mobile that padding
  // is the intentional 64px clearance above the fixed tab bar.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(300);
  const flush = await page.evaluate(() => {
    const footer = document.querySelector('footer.cr-footer')!;
    const shell = document.querySelector('.cr-shell')!;
    const fr = footer.getBoundingClientRect();
    const shellPadBottom = parseFloat(getComputedStyle(shell).paddingBottom);
    return {
      footerBottomViewport: fr.bottom,
      viewportH: window.innerHeight,
      shellPadBottom,
      footerBottomDoc: fr.bottom + window.scrollY,
      docH: document.documentElement.scrollHeight,
    };
  });
  expect(
    Math.abs(flush.footerBottomViewport - (flush.viewportH - flush.shellPadBottom)),
    `footer bottom ${flush.footerBottomViewport} should sit ${flush.shellPadBottom}px above viewport bottom ${flush.viewportH} on ${route}`,
  ).toBeLessThanOrEqual(2);
  // No gap below the footer in the document either.
  expect(
    Math.abs(flush.docH - flush.footerBottomDoc - flush.shellPadBottom),
    `document should end at the footer (+ shell padding) on ${route}`,
  ).toBeLessThanOrEqual(2);

  // Centring: when the page is short enough to leave real slack in
  // <main>, the slack must be split above/below the content — not all
  // dumped between the last content and the footer (the HEAD defect).
  const centring = await page.evaluate(() => {
    const main = document.querySelector('main.cr-main')!;
    const pageEl = document.querySelector('.cr-page')!;
    const mr = main.getBoundingClientRect();
    const pr = pageEl.getBoundingClientRect();
    const cs = getComputedStyle(main);
    const padTop = parseFloat(cs.paddingTop);
    const padBottom = parseFloat(cs.paddingBottom);
    const topSlack = pr.top - mr.top - padTop;
    const bottomSlack = mr.bottom - pr.bottom - padBottom;
    return { topSlack, bottomSlack, slack: topSlack + bottomSlack };
  });
  if (centring.slack > 120) {
    expect(
      centring.topSlack,
      `content should not sit glued to the top of main on ${route} (top slack ${centring.topSlack}, bottom slack ${centring.bottomSlack})`,
    ).toBeGreaterThan(40);
    expect(
      Math.abs(centring.topSlack - centring.bottomSlack),
      `slack should be split evenly on ${route} (top ${centring.topSlack}, bottom ${centring.bottomSlack})`,
    ).toBeLessThanOrEqual(48);
  }
  expectClean(c);
}

async function checkLandingFlush(page: Page) {
  const c = collectErrors(page);
  await page.goto('/');
  await expect(page.getByTestId('hero')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(300);
  const m = await page.evaluate(() => {
    const footer = document.querySelector('footer.cr-footer')!;
    const fr = footer.getBoundingClientRect();
    return {
      footerBottomViewport: fr.bottom,
      viewportH: window.innerHeight,
      footerBottomDoc: fr.bottom + window.scrollY,
      docH: document.documentElement.scrollHeight,
    };
  });
  expect(Math.abs(m.footerBottomViewport - m.viewportH)).toBeLessThanOrEqual(2);
  expect(Math.abs(m.docH - m.footerBottomDoc)).toBeLessThanOrEqual(2);
  expectClean(c);
}

test.describe('footer flush + short pages centred (R6-3)', () => {
  for (const [route, testid] of SHORT_PAGES) {
    test(`footer flush and content centred on ${route}`, async ({ page }) => {
      await checkShortPage(page, route, testid);
    });
  }

  test('landing footer stays flush (long page, no centring change)', async ({ page }) => {
    await checkLandingFlush(page);
  });
});

// The parent's re-test viewport: the 404/~420px and /proof/~190px voids
// were measured at 1920x1080, where the slack is largest. Same checks at
// that viewport (Chromium-only geometry, like hero.spec.ts D1/D4).
test.describe('footer flush + short pages centred at 1920x1080 (R6-3)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  for (const [route, testid] of SHORT_PAGES) {
    test(`footer flush and content centred on ${route} at 1920px`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'R6-3 geometry is Chromium-only at 1920px');
      await checkShortPage(page, route, testid);
    });
  }

  test('landing footer stays flush at 1920px', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'R6-3 geometry is Chromium-only at 1920px');
    await checkLandingFlush(page);
  });
});

test.describe('hero envelope strip is legible (R6-4)', () => {
  test('ILLUSTRATION tag text contrasts with the dark strip', async ({ page }) => {
    const c = collectErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('hero-specimen')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    const m = await page.evaluate(() => {
      const card = document.querySelector('.cr-hero__under') as HTMLElement;
      const tag = card.querySelector('.cr-tag--illustration') as HTMLElement;
      const mono = card.querySelector('.cr-mono') as HTMLElement;
      const cs = getComputedStyle(card);
      return {
        text: card.textContent,
        tagText: tag.textContent,
        tagColor: getComputedStyle(tag).color,
        monoColor: getComputedStyle(mono).color,
        cardBg: cs.backgroundColor,
      };
    });
    expect(m.text).toContain('shortlist');
    expect(m.text).toContain('3 of 3 signed');
    expect(m.text).toContain('not on chain yet');
    expect(m.tagText).toBe('Illustration');
    // The HEAD defect: tag colour #3A352F on #1B1815 is ~1.5:1 — the label
    // is invisible and the strip reads as an empty dashed box.
    expect(contrast(m.tagColor, m.cardBg), `tag text ${m.tagColor} on ${m.cardBg}`).toBeGreaterThanOrEqual(3);
    expect(contrast(m.monoColor, m.cardBg), `status text ${m.monoColor} on ${m.cardBg}`).toBeGreaterThanOrEqual(4.5);
    expectClean(c);
  });
});
