// Photographs the title scene on High, without texts: node tools/qa/title.mjs <folder>. Encode title.png as AVIF (at
// most 120 KB) into apps/web/src/game/title.avif. Needs the e2e build.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../../', import.meta.url)), base = 'http://localhost:8797';
const server = spawn(process.execPath, ['apps/api/dist/server.js'], { cwd: root, env: { ...process.env, PORT: '8797', STATIC_DIR: root + 'apps/web/dist' }, stdio: ['ignore', 'ignore', 'inherit'] });
for (;;) { try { if ((await fetch(`${base}/health`)).ok) break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--window-size=1960,1210'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
await page.addInitScript(() => localStorage.setItem('tw-settings', JSON.stringify({ state: { quality: 'high', volume: 0, voices: false }, version: 2 })));
await page.goto(`${base}/?qa=1`);
await page.waitForFunction(() => window.game?.get().ready && performance.getEntriesByName('tw:reflections').length, null, { timeout: 240000 });
await page.screenshot({ path: process.argv[2] + '/title-hud.png' });
await page.addStyleTag({ content: 'body > :not(#root), .overlay { visibility: hidden !important }' });
await page.evaluate(() => new Promise((r) => { let n = 6; const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); }));
await page.screenshot({ path: process.argv[2] + '/title.png' });
await browser.close(); server.kill(); process.exit(0);
