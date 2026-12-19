import { build } from 'esbuild';

// `--test` keeps the rule-based opponent for the browser tests. Production builds drop it.
const test = process.argv.includes('--test');
await build({
  entryPoints: ['src/server.ts', 'src/worker.ts'], outdir: 'dist', bundle: true, platform: 'node', format: 'esm', target: 'node22', sourcemap: test, minifySyntax: true,
  define: { __MOCK_LLM__: String(test) },
  // Workspace code and QuickJS are bundled; the API's own npm dependencies stay external.
  external: ['fastify', '@fastify/*', '@anthropic-ai/sdk', 'ioredis', 'pg'],
});
