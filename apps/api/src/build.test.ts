import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import * as hints from '@tumblewright/vault/hints';
import * as opponent from '@tumblewright/vault/opponent';

/** Same settings as build.mjs, into a separate folder. */
async function bundle(mock: boolean) {
  const outdir = fileURLToPath(new URL(`../dist/check-${mock}`, import.meta.url));
  await build({ entryPoints: [fileURLToPath(new URL('./pages.ts', import.meta.url))], outdir, bundle: true, platform: 'neutral', mainFields: ['module', 'main'], format: 'esm', minifySyntax: true, define: { __MOCK_LLM__: String(mock) }, external: ['node:*'] });
  const text = readFileSync(`${outdir}/pages.js`, 'utf8');
  rmSync(outdir, { recursive: true });
  return text;
}

test('production builds do not contain the rule-based opponent', async () => {
  const marker = /simulatedHelpdesk|simulatedBriefing/;
  assert.ok(opponent.simulatedHelpdesk);
  assert.match(await bundle(true), marker);
  const hosted = await bundle(false);
  assert.doesNotMatch(hosted, marker);
  // The host allows no compiled code from a string and little processor time: the player's code never runs there.
  assert.doesNotMatch(hosted, /quickjs/i);
});

test('the pages do not contain what only the server may know', async () => {
  const { outputFiles } = await build({ entryPoints: [fileURLToPath(new URL('../../web/src/i18n/index.ts', import.meta.url)), fileURLToPath(new URL('../../web/src/briefing/desk.tsx', import.meta.url))], outdir: 'x', write: false, bundle: true, format: 'esm', jsx: 'automatic', loader: { '.css': 'empty', '.avif': 'empty', '.woff2': 'empty' }, external: ['react', 'react-dom', 'react/*', '@fontsource-variable/*'] });
  const text = outputFiles.map((f) => f.text).join('\n');
  for (const hint of Object.values(hints.HINTS).flat()) assert.ok(!text.includes(hint.slice(0, 40)), hint);
  assert.doesNotMatch(text, /makeCase|helpdeskPrompt|REFERENCE/);
});

test('the build script sets the flag from its arguments', () => {
  const script = readFileSync(new URL('../build.mjs', import.meta.url), 'utf8');
  assert.match(script, /define: \{ __MOCK_LLM__: String\(test\) \}/);
  assert.match(script, /test = process\.argv\.includes\('--test'\)/);
  execFileSync(process.execPath, ['--check', fileURLToPath(new URL('../build.mjs', import.meta.url))]);
});
