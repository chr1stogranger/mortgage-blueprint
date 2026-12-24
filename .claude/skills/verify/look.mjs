#!/usr/bin/env node
// Open a page at desktop and phone width, save a screenshot of each, and print
// anything the page logged as an error. Used by the verify skill.
//   node .claude/skills/verify/look.mjs <url> [outDir] [--wait=ms] [--hash=tab] [--click="text"]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

// Cloud sessions ship Playwright globally, where only require() finds it.
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2);
const flags = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || '1']; }));
const [url, outDir = '/tmp/verify'] = args.filter(a => !a.startsWith('--'));
if (!url) { console.error('usage: look.mjs <url> [outDir] [--wait=ms] [--hash=tab] [--click="text"]'); process.exit(2); }
mkdirSync(outDir, { recursive: true });

const SIZES = [['desktop', 1440, 900], ['phone', 375, 812]];
const browser = await chromium.launch();
let bad = 0;
for (const [name, width, height] of SIZES) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  const outside = new Set();
  const here = new URL(url).origin;
  page.on('console', m => {
    if (m.type() !== 'error') return;
    // A call to another site that the session's network refused is not a bug in the page.
    let from = ''; try { from = new URL(m.location().url).origin; } catch { /* no location */ }
    if (from && from !== here && /Failed to load resource/.test(m.text())) outside.add(from);
    else errors.push(m.text());
  });
  page.on('pageerror', e => errors.push('uncaught: ' + e.message));
  page.on('requestfailed', r => { if (new URL(r.url()).origin === new URL(url).origin) errors.push('failed: ' + r.url()); });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(Number(flags.wait || 4000));
  // --hash=leads sets the address-bar #hash (how Ops switches tabs) without a click.
  if (flags.hash) { await page.evaluate(h => { window.location.hash = h; }, flags.hash); await page.waitForTimeout(1500); }
  // --click="words" clicks the first match that can really be clicked at this
  // width (a phone hides the sidebar, so the first match is often off screen).
  if (flags.click) {
    const hits = [
      ...await page.getByRole('button', { name: flags.click }).all(),
      ...await page.getByRole('link', { name: flags.click }).all(),
      ...await page.getByText(flags.click, { exact: false }).all(),
    ].slice(0, 6);
    let done = false;
    for (const el of hits) {
      // A direct click, not a simulated mouse: under headless Chromium the
      // apps' animations keep the page too busy for Playwright's own click.
      if (!(await el.isVisible())) continue;
      const box = await el.boundingBox();
      const vp = page.viewportSize();
      if (!box || box.x + box.width <= 0 || box.x >= vp.width) continue;   // parked off screen (a closed drawer)
      await el.evaluate(n => n.click()); done = true; break;
    }
    if (!done) errors.push(`could not click "${flags.click}" at this width`);
    await page.waitForTimeout(1500);
  }
  const file = join(outDir, `${name}.png`);
  await page.screenshot({ path: file });
  const text = (await page.evaluate(() => document.body.innerText)).trim();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log(`\n== ${name} ${width}x${height} -> ${file}`);
  console.log(`ended at: ${page.url()}`);
  console.log(`visible text: ${text.length} characters${text.length < 40 ? '  (BLANK PAGE?)' : ''}`);
  if (wide > 2) console.log(`sideways scroll: page is ${wide}px wider than the screen`);
  console.log(errors.length ? `errors (${errors.length}):\n  ` + [...new Set(errors)].slice(0, 15).join('\n  ') : 'errors: none');
  if (outside.size) console.log('not reachable from here (not counted): ' + [...outside].join(', '));
  if (errors.length || text.length < 40) bad++;
  await page.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
