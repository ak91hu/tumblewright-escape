// Checks the download budgets of the specification against the production build. Code and fonts count as the browser
// receives them: text compressed with brotli, fonts and baked data as they are.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PATTERNED } from '../packages/scene/src/index.ts';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';

const dist = fileURLToPath(new URL('../apps/web/dist/', import.meta.url)), MB = 1e6;
if (!existsSync(`${dist}.vite/manifest.json`)) throw new Error('Please run "pnpm build" first.');
const manifest = JSON.parse(readFileSync(`${dist}.vite/manifest.json`, 'utf8')), sizes = new Map();
const brotli = (f) => { if (!sizes.has(f)) { const b = readFileSync(dist + f); sizes.set(f, /\.(woff2|pack|avif|ktx2)$/.test(f) ? b.length : brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }).length); } return sizes.get(f); };
/** Files that a chunk needs; `lazy` also follows dynamic imports whose name matches. */
function files(entry, lazy = () => false, seen = new Set()) {
  const c = manifest[entry];
  if (!c || seen.has(entry)) return new Set();
  seen.add(entry);
  const out = new Set([c.file, ...(c.css ?? []), ...(c.assets ?? [])]);
  for (const i of [...(c.imports ?? []), ...(c.dynamicImports ?? []).filter(lazy)]) for (const f of files(i, lazy, seen)) out.add(f);
  return out;
}
// Browsers load only the subsets that a page uses: latin. Hungarian adds its table of texts and four tiny files, which
// an English player never loads.
// three.js adds a copy of its transcoder to the build, which is never loaded: the game uses the one in baked/.
const used = (set) => [...set].filter((f) => !/basis_transcoder/.test(f) && !/-(latin-ext|cyrillic|cyrillic-ext|greek|greek-ext|vietnamese)-/.test(f));
const sum = (list) => list.reduce((n, f) => n + brotli(f), 0);
const baked = readdirSync(`${dist}baked`), weigh = (name) => baked.filter((f) => f.startsWith(`${name}.`)).reduce((n, f) => n + statSync(`${dist}baked/${f}`).size, 0);
const pictures = (name) => PATTERNED[name].reduce((n, s) => n + weigh(s), 0), stage = (name) => weigh(name) + pictures(name);

const page = (html) => Object.keys(manifest).find((k) => k === html), physics = Object.keys(manifest).find((k) => /rapier/.test(k)), notPhysics = (k) => !/rapier|i18n\/hu/.test(k);
const core = used(files(page('index.html'), notPhysics)), own = core.filter((f) => f.endsWith('.js') && !/view-/.test(f)), hud = core.filter((f) => /hud|barlow|instrument|inter-/.test(f));
const workstation = used(files(page('prompt-injection/index.html'))), sorting = used(files(page('sorting/index.html'))), briefing = used(files(page('briefing/index.html'))), dispatch = used(files(page('dispatch/index.html'))), studio = used(files(page('studio/index.html'))), canteen = used(files(page('canteen/index.html'))), robot = used(files(page('robot/index.html'), () => true)).concat(readdirSync(`${dist}assets`).filter((f) => /worker/.test(f)).map((f) => `assets/${f}`));
const gzipOwn = own.reduce((n, f) => n + gzipSync(readFileSync(dist + f)).length, 0), rapier = physics ? brotli(manifest[physics].file) : 0;

const transcoder = baked.filter((f) => f.startsWith('basis_transcoder')).reduce((n, f) => n + brotli(`baked/${f}`), 0);
const rows = [
  ['application core', sum(core) + transcoder, 1.2 * MB],
  ['prologue', stage('stairs') + weigh('burst') + weigh('water') + weigh('sounds') + weigh('ui'), 10 * MB],
  ['room 1 (with the physics engine)', stage('office') + weigh('loose') + weigh('leaves') + weigh('rooms') + weigh('clue') + weigh('chapter') + rapier, 46 * MB],
  ['room 2', weigh('key'), 11 * MB],
  // Not in the specification, which knows two rooms.
  ['room 3', weigh('sorting'), 4 * MB],
  ['room 4', weigh('suite') + weigh('parquet'), 4 * MB],
  ['room 5', weigh('dispatch') + weigh('checker'), 3.5 * MB],
  ['room 6', weigh('studio') + weigh('brickWhite'), 3.5 * MB],
  ['room 7', weigh('canteen'), 3.5 * MB],
  ['exit', stage('street'), 12 * MB],
  // Neither the scanned things nor the people were in the specification.
  ['things to read', weigh('props'), 4 * MB],
  ['people and their voices', ['noemi', 'mireille', 'subrata', 'moves'].reduce((n, x) => n + weigh(`people-${x}`), 0) + weigh('people'), 9 * MB],
  ['music, one piece after the other', weigh('music'), 8 * MB],
];
// Finer pictures that only Standard and High load, after the start.
const lite = (name, pattern) => [name, pattern].reduce((n, x) => n + baked.filter((f) => f.startsWith(`${x}.`) && !f.includes('.fine.')).reduce((m, f) => m + statSync(`${dist}baked/${f}`).size, 0), 0);
const total = rows.reduce((n, r) => n + r[1], 0), fine = baked.filter((f) => f.includes('.fine.')).reduce((n, f) => n + statSync(`${dist}baked/${f}`).size, 0);
rows.push(['room 5, Lite', lite('dispatch', 'checker'), 2.7 * MB], ['room 6, Lite', lite('studio', 'brickWhite'), 2.7 * MB], ['room 7, Lite', lite('canteen'), 2.7 * MB], ['everything, Standard', total, 80 * MB], ['everything, Lite', total - fine, 53 * MB], ['first playable state', rows[0][1] + rows[1][1] + stage('office'), 50 * MB], ['/prompt-injection/', sum(workstation) + weigh('clue') + weigh('desk') + weigh('office.probes') + transcoder, 3.1 * MB], ['/sorting/', sum(sorting), 1 * MB], ['/dispatch/', sum(dispatch), 1 * MB], ['/studio/', sum(studio), 1 * MB], ['/canteen/', sum(canteen), 1 * MB], ['/robot/', sum(robot) + ['robot', 'office.probes', 'office.light', 'office.pano', 'basis_transcoder'].reduce((n, x) => n + weigh(x), 0) + [...PATTERNED.office, 'leaves'].reduce((n, x) => n + weigh(`desk.${x}`), 0), 8 * MB], ['/briefing/', sum(briefing), 1 * MB], ['own code of the game, gzip', gzipOwn, 0.3 * MB], ['HUD with fonts', sum(hud), 0.12 * MB]);
let failed = false;
for (const [name, size, limit] of rows) { const bad = size > limit; failed ||= bad; console.log(`${bad ? 'OVER' : 'ok  '} ${name.padEnd(36)} ${(size / MB).toFixed(3).padStart(7)} MB of ${(limit / MB).toFixed(2)} MB`); }
process.exit(failed ? 1 : 0);
