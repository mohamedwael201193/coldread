// Shared e2e helpers.
//
// Browser-network fact (verified 2026-11-29): Chromium/WebKit in this VM
// cannot fetch ANY external URL (even example.com fails), while curl works.
// The app handles that correctly — it falls back to the recorded snapshot
// and labels it honestly — but the browser still logs one console error per
// failed external fetch ("Failed to load resource"). Those messages are
// environment noise, not app errors, so the collector separates them:
//  - errors: pageerrors + all other console errors (must be empty).
//  - externalNetFailures: failed-resource messages whose location URL is an
//    expected external host (Diana RPC, Coldread API). A failed LOCAL asset
//    (localhost) is never filtered and fails the test.
import { expect, test, type Page } from '@playwright/test';

export const EXTERNAL_HOSTS = new Set(['evm-testnet.qore.host', 'coldread-api.vercel.app']);

export interface Collected {
  errors: string[];
  externalNetFailures: string[];
}

/** Attach listeners; call before goto. Returns the live collector. */
export function collectErrors(page: Page): Collected {
  const c: Collected = { errors: [], externalNetFailures: [] };
  page.on('pageerror', (e) => c.errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    if (text.startsWith('Failed to load resource')) {
      const url = m.location()?.url ?? '';
      const host = (() => {
        try {
          return new URL(url).host;
        } catch {
          return '';
        }
      })();
      if (host && EXTERNAL_HOSTS.has(host)) {
        c.externalNetFailures.push(url);
        return;
      }
    }
    c.errors.push(`console: ${text.slice(0, 300)}`);
  });
  return c;
}

/** Assert the page was clean (external fetch failures recorded separately). */
export function expectClean(c: Collected) {
  expect(c.errors, `page/console errors:\n${c.errors.join('\n')}`).toEqual([]);
  for (const u of c.externalNetFailures) {
    expect(EXTERNAL_HOSTS.has(new URL(u).host), `unexpected external failure: ${u}`).toBe(true);
  }
}

export async function shot(page: Page, name: string) {
  await page.screenshot({ path: `../evidence/screenshots/${test.info().project.name}-${name}.png` });
}
