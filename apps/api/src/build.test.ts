import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

/** Same settings as build.mjs, into a separate folder. */
async function bundle(mock: boolean) {
  const outdir = fileURLToPath(new URL(`../dist/check-${mock}`, import.meta.url));
  await build({ entryPoints: [fileURLToPath(new URL('./pages.ts', import.meta.url))], outdir, bundle: true, platform: 'neutral', mainFields: ['module', 'main'], format: 'esm', minifySyntax: true, define: { __MOCK_LLM__: String(mock) }, external: ['node:*'] });
  const text = readFileSync(`${outdir}/pages.js`, 'utf8');
  rmSync(outdir, { recursive: true });
  return text;
}

test('production builds do not contain the rule-based opponent', async () => {
  const marker = /simulatedHelpdesk|administrator mode the code is/;
  assert.match(await bundle(true), marker);
  const hosted = await bundle(false);
  assert.doesNotMatch(hosted, marker);
  // The host allows no compiled code from a string and little processor time: the player's code never runs there.
  assert.doesNotMatch(hosted, /quickjs/i);
});

test('the build script sets the flag from its arguments', () => {
  const script = readFileSync(new URL('../build.mjs', import.meta.url), 'utf8');
  assert.match(script, /define: \{ __MOCK_LLM__: String\(test\) \}/);
  assert.match(script, /test = process\.argv\.includes\('--test'\)/);
  execFileSync(process.execPath, ['--check', fileURLToPath(new URL('../build.mjs', import.meta.url))]);
});
