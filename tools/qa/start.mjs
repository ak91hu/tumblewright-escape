// Measures the steps from opening the page to a playable game. Usage: node tools/qa/start.mjs [quality] [runs]
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const [quality = 'standard', runs = '3', extra = ''] = process.argv.slice(2), root = new URL('../../', import.meta.url), base = 'http://localhost:8793';
const server = spawn(process.execPath, [fileURLToPath(new URL('apps/api/dist/server.js', root))], { env: { ...process.env, PORT: '8793', STATIC_DIR: fileURLToPath(new URL('apps/web/dist', root)) }, stdio: ['ignore', 'ignore', 'inherit'] });
process.on('exit', () => server.kill());
let gone;
server.on('exit', (c) => { gone = c; });
for (const end = Date.now() + 60000; ;) { if (gone !== undefined || Date.now() > end) throw new Error('The server did not start'); try { if ((await fetch(`${base}/health`)).ok) break; } catch { await new Promise((r) => setTimeout(r, 50)); } }
for (let i = 0; i < Number(runs); i++) {
  const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] }), page = await (await browser.newContext({ viewport: { width: 1440, height: 810 } })).newPage();
  await page.addInitScript((q) => localStorage.setItem('tw-settings', JSON.stringify({ state: { quality: q, volume: 0 }, version: 2 })), quality);
  await page.goto(`${base}/${extra}`);
  await page.waitForSelector('.title h1');
  const title = await page.evaluate(() => performance.now());
  await page.waitForFunction(() => window.game?.get().ready, null, { timeout: 180000 });
  const ready = await page.evaluate(() => performance.now());
  await page.waitForFunction(() => performance.getEntriesByName('tw:reflections').length, null, { timeout: 180000 });
  const marks = await page.evaluate(() => performance.getEntriesByType('mark').filter((m) => m.name.startsWith('tw:')).map((m) => `${m.name.slice(3)} ${(m.startTime / 1000).toFixed(1)}`));
  console.log(`${quality} #${i + 1}: title ${(title / 1000).toFixed(2)} s, playable ${(ready / 1000).toFixed(1)} s | ${marks.join(' | ')}`);
  await browser.close();
}
server.kill();
process.exit(0);
