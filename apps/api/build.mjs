import { build } from 'esbuild';

// `--test` keeps the rule-based opponent for the browser tests. Production builds drop it.
const test = process.argv.includes('--test');
const common = { outdir: 'dist', bundle: true, format: 'esm', sourcemap: test, minifySyntax: true, define: { __MOCK_LLM__: String(test) } };
// server.js runs on Node.js, for development and the browser tests; pages.js is the API of the hosted game.
await build({ ...common, entryPoints: ['src/server.ts'], platform: 'node', target: 'node22', external: ['@hono/node-server'] });
await build({ ...common, entryPoints: ['src/pages.ts'], platform: 'neutral', mainFields: ['module', 'main'], conditions: ['worker'], target: 'es2023', external: ['node:*'] });
