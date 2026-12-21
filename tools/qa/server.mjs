// Starts the game for the checks and waits until it answers: on Node.js, or with E2E_RUNTIME=pages on the runtime and the
// database of the static host, as `pnpm build:pages --test` leaves it.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
export async function startServer(port, env = {}) {
  const hosted = process.env.E2E_RUNTIME === 'pages', base = `http://localhost:${port}`;
  const args = hosted
    ? [join(dirname(createRequire(import.meta.url).resolve('wrangler/package.json')), 'bin/wrangler.js'), 'pages', 'dev', '--port', String(port), '--show-interactive-dev-session=false', '--binding', 'HMAC_SECRET=only-for-the-checks', ...Object.entries(env).map(([k, v]) => `${k}=${v}`)]
    : [join(root, 'apps/api/dist/server.js')];
  // The host's tool prints every request; it is only shown when the start fails.
  const server = spawn(process.execPath, args, { cwd: root, env: { ...process.env, PORT: String(port), STATIC_DIR: join(root, 'apps/web/dist'), WRANGLER_SEND_METRICS: 'false', ...env }, stdio: ['ignore', hosted ? 'pipe' : 'ignore', hosted ? 'pipe' : 'inherit'] });
  let gone, output = '';
  for (const s of [server.stdout, server.stderr]) s?.on('data', (d) => { output = (output + d).slice(-6000); });
  server.on('exit', (code) => { gone = code ?? -1; });
  process.on('exit', () => server.kill());
  for (const end = Date.now() + 120000; ;) {
    if (gone !== undefined || Date.now() > end) throw new Error(`The server did not start\n${output}`);
    try { if ((await fetch(`${base}/health`)).ok) return { base, kill: () => server.kill(), output: () => output }; } catch { /* Not yet. */ }
    await new Promise((r) => setTimeout(r, 50));
  }
}
