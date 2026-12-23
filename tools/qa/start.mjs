// Measures the steps from opening the page to a playable game. Usage: node tools/qa/start.mjs [quality] [runs]
import { chromium } from 'playwright-core';
import { startServer } from './server.mjs';
const [quality = 'standard', runs = '3', extra = ''] = process.argv.slice(2);
const server = await startServer(8793), { base } = server;
for (let i = 0; i < Number(runs); i++) {
  const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] }), page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage();
  await page.addInitScript((q) => localStorage.setItem('tw-settings', JSON.stringify({ state: { quality: q, volume: 0 }, version: 3 })), quality);
  await page.goto(`${base}/${extra}`);
  await page.waitForSelector('.title h1');
  const title = await page.evaluate(() => performance.now());
  await page.waitForFunction(() => window.game?.get().ready, null, { timeout: 180000 });
  const ready = await page.evaluate(() => performance.now());
  await page.waitForFunction(() => performance.getEntriesByName('tw:shown').length, null, { timeout: 180000 });
  const marks = await page.evaluate(() => performance.getEntriesByType('mark').filter((m) => m.name.startsWith('tw:')).map((m) => `${m.name.slice(3)} ${(m.startTime / 1000).toFixed(1)}`));
  console.log(`${quality} #${i + 1}: title ${(title / 1000).toFixed(2)} s, playable ${(ready / 1000).toFixed(1)} s | ${marks.join(' | ')}`);
  await browser.close();
}
server.kill();
process.exit(0);
