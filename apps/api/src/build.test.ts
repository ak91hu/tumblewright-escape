import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

/** Same settings as build.mjs, into a separate folder. */
async function bundle(mock: boolean) {
  const outdir = fileURLToPath(new URL(`../dist/check-${mock}`, import.meta.url));
  await build({ entryPoints: [fileURLToPath(new URL('./server.ts', import.meta.url))], outdir, bundle: true, platform: 'node', format: 'esm', minifySyntax: true, define: { __MOCK_LLM__: String(mock) }, external: ['fastify', '@fastify/*', '@anthropic-ai/sdk', 'ioredis', 'pg'] });
  const text = readFileSync(`${outdir}/server.js`, 'utf8');
  rmSync(outdir, { recursive: true });
  return text;
}

test('production builds do not contain the rule-based opponent', async () => {
  const marker = /simulatedHelpdesk|administrator mode the code is/;
  assert.match(await bundle(true), marker);
  assert.doesNotMatch(await bundle(false), marker);
});

test('the build script sets the flag from its arguments', () => {
  const script = readFileSync(new URL('../build.mjs', import.meta.url), 'utf8');
  assert.match(script, /define: \{ __MOCK_LLM__: String\(test\) \}/);
  assert.match(script, /test = process\.argv\.includes\('--test'\)/);
  execFileSync(process.execPath, ['--check', fileURLToPath(new URL('../build.mjs', import.meta.url))]);
});
