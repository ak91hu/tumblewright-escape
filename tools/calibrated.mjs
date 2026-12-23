// The check against the real model costs tokens, so it runs only when something changed that it depends on: the server,
// the prompts and solutions in the vault, the check itself, or the model. calibrated.txt holds the state that passed last.
// Usage: node tools/calibrated.mjs          succeeds if nothing changed since then
//        node tools/calibrated.mjs --keep   notes the present state, after "pnpm calibrate" has passed
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url)), FILE = at('calibrated.txt'), { LLM_URL, LLM_MODEL } = JSON.parse(readFileSync(at('wrangler.json'), 'utf8')).vars;
const files = ['apps/api/src', 'packages/vault/src'].flatMap((d) => readdirSync(at(d)).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).sort().map((f) => `${d}/${f}`)).concat('packages/vault/src/checks/calibrate.ts');
const hash = createHash('sha256').update(JSON.stringify([LLM_URL, LLM_MODEL, files.map((f) => [f, readFileSync(at(f), 'utf8').replace(/\r\n/g, '\n')])])).digest('hex');

if (process.argv.includes('--keep')) writeFileSync(FILE, `${hash}\n`);
const same = readFileSync(FILE, 'utf8').trim() === hash;
console.log(same ? `Nothing changed since the last check that passed, over ${files.length} files.` : `Something changed since the last check that passed. The new state is ${hash}`);
process.exitCode = same ? 0 : 1;
