// Builds the spike, measures every renderer in headed Chrome on the real GPU, and prints bundle sizes.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { readdirSync, readFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const here = fileURLToPath(new URL('.', import.meta.url)), web = fileURLToPath(new URL('../../apps/web/', import.meta.url)), shots = fileURLToPath(new URL('../../qa/shots/spike/', import.meta.url));
const need = createRequire(web + 'package.json'), { build, preview } = await import(new URL(`file:///${need.resolve('vite').replaceAll('\\', '/')}`).href);
const dir = (n) => need.resolve(n === 'n8ao' ? '@react-three/postprocessing' : n);
await build({ root: here, logLevel: 'warn', build: { target: 'es2022', outDir: here + 'dist', emptyOutDir: true }, resolve: { alias: [{ find: 'n8ao', replacement: createRequire(dir('n8ao')).resolve('n8ao').replace(/N8AO\.[cm]?js$/, 'N8AO.js') }, { find: /^three$/, replacement: web + 'node_modules/three/build/three.module.js' }, { find: 'postprocessing', replacement: web + 'node_modules/postprocessing/build/index.js' }] } });
for (const f of readdirSync(here + 'dist/assets')) { const b = readFileSync(here + 'dist/assets/' + f); console.log(f, b.length, 'gzip', gzipSync(b).length, 'brotli', brotliCompressSync(b).length); }
const server = await preview({ root: here, preview: { port: 4177 }, build: { outDir: here + 'dist' } });
mkdirSync(shots, { recursive: true });
for (const r of ['webgl', 'webgpu-gl', 'webgpu', 'webgl', 'webgpu-gl', 'webgpu', 'webgpu-gl&detail=1', 'webgpu&detail=1']) {
  const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--window-size=1960,1200'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('console', (m) => { if (m.type() !== 'log') console.log(`[${r}] ${m.text().slice(0, 300)}`); });
  await page.goto(`http://localhost:4177/?r=${r}`);
  await page.waitForFunction(() => window.__result, null, { timeout: 240000 }).catch((e) => console.log(r, e.message));
  console.log(JSON.stringify(await page.evaluate(async () => ({ ...window.__result, adapter: await (async () => { const a = await navigator.gpu?.requestAdapter().catch(() => null); return a ? `${a.info.vendor} ${a.info.architecture} ${a.info.description} fallback=${a.info.isFallbackAdapter}` : 'none'; })() }))));
  await page.screenshot({ path: `${shots}${r.replace(/\W/g, '_')}.png` }).catch(() => {});
  await browser.close();
}
await server.close();
process.exit(0);
