// Render scripts/og.html to public/og.png at exactly 1200x630, and
// scripts/cover.html to public/cover.png at 1920x1080 (the 16:9 cover).
// Usage: node scripts/render-og.mjs  (run from app/)
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, 'og.html');
const out = path.join(root, '..', 'public', 'og.png');

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(`file://${src}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out });
  const cover = await browser.newPage({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 1.6 });
  await cover.goto(`file://${path.join(root, 'cover.html')}`);
  await cover.evaluate(() => document.fonts.ready);
  await cover.screenshot({ path: path.join(root, '..', 'public', 'cover.png') });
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
