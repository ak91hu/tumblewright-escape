// Rules of the repository that nobody notices until they are broken.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url)), read = (p) => readFileSync(root + p, 'utf8'), git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
const tracked = git('ls-files', '-z').split('\0').filter(Boolean), workflows = readdirSync(`${root}.github/workflows`).map((f) => [f, read(`.github/workflows/${f}`)]);

test('the answers and the key never become part of the repository', () => {
  assert.deepEqual(tracked.filter((f) => f.startsWith('packages/vault/src/') || /(^|\/)\.vault-key$|(^|\/)\.env$/.test(f)), []);
  for (const f of ['packages/vault/src/solutions.ts', '.vault-key', '.env']) assert.equal(git('check-ignore', f).trim(), f);
  assert.ok(!readFileSync(`${root}packages/vault/vault.bin`).includes('export const'), 'the vault is not encrypted');
});

test('every file of the vault has a harmless counterpart', () => {
  const files = (dir) => readdirSync(`${root}packages/vault/${dir}`).filter((f) => f.endsWith('.ts')).sort();
  // The attacks and the Hungarian halves of the server's texts are used only inside the vault.
  assert.deepEqual(files('src').filter((f) => !['attacks.ts', 'briefing-hu.ts', 'opponent-hu.ts', 'server-hu.ts'].includes(f)), files('sample'));
  const names = (dir, f) => [...read(`packages/vault/${dir}/${f}`).matchAll(/^export (?:async )?(?:const|function|class) (\w+)/gm)].map((m) => m[1]);
  for (const f of files('sample')) for (const name of names('src', f)) if (used(name, f)) assert.ok(names('sample', f).includes(name), `${f}: ${name}`);
});
const code = tracked.filter((f) => /^(apps|packages)\/.*\.tsx?$/.test(f) && !f.startsWith('packages/vault/')).map(read);
const used = (name, file) => code.some((text) => new RegExp(`import (?:type )?\\{[^}]*\\b${name}\\b[^}]*\\} from '@tumblewright/vault/${file.slice(0, -3)}'`).test(text));

test('workflows run only what is pinned, with as few rights as possible', () => {
  for (const [name, text] of workflows) {
    for (const [, action] of text.matchAll(/uses:\s*(\S+)/g)) assert.match(action, /@[0-9a-f]{40}$/, `${name}: ${action}`);
    assert.match(text, /^permissions: \{ contents: read\b/m, name);
    assert.doesNotMatch(text, /pull_request_target/, name);
    for (const job of text.split(/^ {2}(?=[\w-]+:\n)/m).slice(1)) if (/contents: write/.test(job)) assert.match(job, /^publish:/, `${name}: only the job "publish" may write`);
  }
});

test('the list of assets is complete and points at releases', () => {
  const { files } = JSON.parse(read('assets.lock.json')), names = new Set(files.map((f) => f.name));
  assert.equal(names.size, files.length);
  for (const f of files) { assert.match(f.sha256, /^[0-9a-f]{64}$/, f.name); assert.ok(f.size > 0 && f.tag && f.chapter, f.name); }
  for (const place of ['prologue', 'office', 'meeting', 'sorting', 'suite', 'dispatch', 'studio', 'canteen', 'street']) assert.ok(names.has(`chapter.${place}.avif`), place);
  for (const stage of ['office', 'stairs', 'sorting', 'suite', 'dispatch', 'studio', 'canteen', 'street']) for (const kind of ['light', 'pano']) assert.ok(names.has(`${stage}.${kind}.ktx2`), `${stage}.${kind}`);
});

test('large files stay out, and the links inside the documents lead somewhere', () => {
  for (const f of tracked) assert.ok(statSync(root + f).size < 2_000_000, f);
  for (const f of tracked.filter((x) => /^[^/]+\.md$/.test(x))) for (const [, link] of read(f).matchAll(/\]\((?!https?:|#|mailto:)([^)\s#]+)/g)) assert.ok(tracked.some((x) => x === link || x.startsWith(`${link.replace(/\/$/, '')}/`)), `${f}: ${link}`);
});
