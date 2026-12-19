// Runs the built game from a single local server: API and static pages on one origin.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../apps/web/dist', import.meta.url)), server = new URL('../apps/api/dist/server.js', import.meta.url);
if (!existsSync(dist) || !existsSync(server)) { console.error('Please run "pnpm build" first.'); process.exit(1); }
process.env.STATIC_DIR ??= dist;
await import(server.href);
console.log(`Open http://localhost:${process.env.PORT ?? 8787}/`);
