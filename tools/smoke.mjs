// Loads the built pages and reports download size and errors. Usage: node tools/smoke.mjs [base URL]
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:8787', browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let failed = false;
for (const [path, ready] of [['/', '.menu'], ['/prompt-injection/helpdesk/', '.overlay:not(.hidden)'], ['/robot/', '.rb .view:not(:has(.veil))']]) {
  const page = await (await browser.newContext()).newPage();
  let bytes = 0;
  const errors = [], sizes = [];
  page.on('response', (r) => sizes.push(r.body().then((b) => { bytes += b.length; }, () => {})));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const t = Date.now();
  await page.goto(base + path);
  await page.waitForSelector(ready, { timeout: 120000 }).catch((e) => errors.push(e.message));
  await Promise.all(sizes);
  console.log(`${path}  ready in ${((Date.now() - t) / 1000).toFixed(1)} s, ${(bytes / 1e6).toFixed(1)} MB, ${errors.length ? errors.join(' | ') : 'no errors'}`);
  failed ||= errors.length > 0;
}
await browser.close();
process.exitCode = failed ? 1 : 0;
