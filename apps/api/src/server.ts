// Runs pages and API on one Node.js server: for development, `pnpm start` and the browser tests. Keeps everything in memory.
import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { Readable } from 'node:stream';
import { serve } from '@hono/node-server';
import { buildApp, PAGE_POLICY } from './app.ts';
import { makeConfig } from './config.ts';
import { createLlm } from './llm.ts';
import { memoryStore, noArchive } from './store.ts';

const { env } = process, port = Number(env.PORT ?? 8787), root = env.STATIC_DIR && normalize(env.STATIC_DIR);
const config = makeConfig({ HMAC_SECRET: randomBytes(32).toString('hex'), ...env }), llm = await createLlm(config);
const app = buildApp({ config, llm, kv: memoryStore(), archive: noArchive });

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.png': 'image/png', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
function page(url: URL): Response {
  const path = join(root!, decodeURIComponent(url.pathname)), inside = path === root || path.startsWith(root!.endsWith(sep) ? root! : root! + sep), folder = inside && existsSync(path) && statSync(path).isDirectory();
  if (folder && !url.pathname.endsWith('/')) return new Response(null, { status: 308, headers: { location: `${url.pathname}/${url.search}` } });
  const file = folder ? join(path, 'index.html') : path, found = inside && existsSync(file), shown = found ? file : join(root!, '404.html');
  return new Response(Readable.toWeb(createReadStream(shown)) as ReadableStream, {
    status: found ? 200 : 404,
    headers: { 'content-type': TYPES[extname(shown)] ?? 'application/octet-stream', 'content-length': String(statSync(shown).size), 'content-security-policy': PAGE_POLICY, 'x-content-type-options': 'nosniff', 'cache-control': /^\/(assets|baked)\//.test(url.pathname) ? 'public, max-age=31536000, immutable' : 'no-cache' },
  });
}
if (root) app.get('*', (c) => page(new URL(c.req.url)));

const server = serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => console.log(`API on port ${port}, AI opponent: ${llm.name}`));
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => { server.close(); process.exit(0); });
