// Render scripts/og.html to public/og.png at exactly 1200x630.
// Usage: node scripts/render-og.mjs  (run from app/)
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, 'og.html');
const out = path.join(root, '..', 'public', 'og.png');

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(`file://${src}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out });
} finally {
  await browser.close();
}

// Verify PNG dimensions from the IHDR chunk (1200x630 expected).
const buf = readFileSync(out);
const width = buf.readUInt32BE(16);
const height = buf.readUInt32BE(20);
console.log(`og.png: ${width}x${height}, ${buf.length} bytes`);
if (width !== 1200 || height !== 630) {
  throw new Error(`unexpected og.png dimensions: ${width}x${height}`);
}
