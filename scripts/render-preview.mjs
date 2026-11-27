#!/usr/bin/env node
// Renders the README's picture of the label: serves the web generator, opens
// it in headless Chrome, waits for the label to build, and screenshots the
// preview, so the picture is the generator's own two-colour preview.
//
//   node scripts/render-preview.mjs [--out=media/label.png] [--hash=text=M4%20SCREWS | --hash=keyring]
//
// Needs Puppeteer's browser (`npx puppeteer browsers install chrome`), or
// Google Chrome installed.

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import puppeteer from 'puppeteer';
import { createServer } from 'vite';

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .map((arg) => /^--([a-z]+)=(.*)$/.exec(arg))
    .filter(Boolean)
    .map(([, name, value]) => [name, value]),
);
const out = args.out ?? 'media/label.png';
const hash = args.hash ?? '';

const server = await createServer({
  configFile: fileURLToPath(new URL('../web/vite.config.ts', import.meta.url)),
  server: { port: 0, strictPort: false },
  logLevel: 'error',
});
await server.listen();
const url = `${server.resolvedUrls.local[0]}${hash ? `#${hash}` : ''}`;

// Puppeteer's own browser if it's installed, else the Chrome on this machine.
const options = { headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
const browser = await puppeteer.launch(options).catch(() => puppeteer.launch({ ...options, channel: 'chrome' }));
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 2 });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await page.goto(url, { waitUntil: 'load' });
  // Square corners, so the picture trims cleanly.
  await page.addStyleTag({ content: '.preview { border: 0; border-radius: 0; }' });
  await page.waitForFunction(
    () => {
      const status = document.getElementById('status');
      return status?.dataset.kind === 'done' || status?.dataset.kind === 'error';
    },
    { timeout: 120_000 },
  );
  const status = await page.$eval('#status', (el) => [el.dataset.kind, el.textContent]);
  if (status[0] !== 'done') throw new Error(`the label didn't build: ${status[1]}`);
  // Two frames, so the preview has drawn.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  mkdirSync(dirname(out), { recursive: true });
  const viewer = await page.$('#viewer');
  await viewer.screenshot({ path: out });
  console.log(`preview -> ${out}`);
} finally {
  await browser.close();
  await server.close();
}
