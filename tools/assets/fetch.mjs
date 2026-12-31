// Puts the baked assets in place under hashed names and writes their addresses for the web build.
// Files listed in assets.lock.json come from the release and are checked against size and SHA-256. A file that is not
// released yet is baked on this machine once and kept in assets-cache/.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as transcoder from './transcoder.mjs';
import { PATTERNED } from '../../packages/scene/src/index.ts';

const root = new URL('../../', import.meta.url), at = (p) => fileURLToPath(new URL(p, root));
const lock = JSON.parse(readFileSync(at('assets.lock.json'), 'utf8')), cache = at('assets-cache/'), out = at('apps/web/public/baked/');
const sha = (b) => createHash('sha256').update(b).digest('hex'), names = {}, STAGES = ['office', 'stairs', 'sorting', 'suite', 'dispatch', 'studio', 'canteen', 'street'];
/** Rooms of the same size lend their light and their picture to a new one until its own has been baked. */
const LENT = { dispatch: 'sorting', studio: 'sorting', canteen: 'studio', checker: 'tileDark', brickWhite: 'ceiling' };
mkdirSync(cache, { recursive: true });
mkdirSync(out, { recursive: true });
const place = (name, file, hash) => { names[name] = name.replace(/(\.[^.]+)$/, `.${hash.slice(0, 10)}$1`); copyFileSync(file, out + names[name]); };

/** Among more than a hundred files a connection breaks now and then. */
async function download(url, tries = 4) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  } catch (e) {
    if (tries === 1) throw e;
    await new Promise((done) => setTimeout(done, 8000 / tries));
    return download(url, tries - 1);
  }
}

for (const [to, from] of Object.entries(LENT)) for (const f of lock.files) {
  const name = f.name.replace(new RegExp(`^(chapter\\.)?${from}\\.(?=(light|pano|probes|color|normal|orm|avif)\\b)`), `$1${to}.`);
  if (name === f.name || lock.files.some((g) => g.name === name) || f.name.includes('.fine.')) continue;
  console.log(`${name} is not released yet; ${f.name} takes its place.`);
  lock.files.push({ ...f, name, from: f.name });
}
for (const f of lock.files) {
  const file = `${cache}${f.sha256.slice(0, 16)}-${f.name}`;
  if (!existsSync(file) || sha(readFileSync(file)) !== f.sha256) {
    const b = await download(`https://github.com/${lock.repository}/releases/download/${f.tag}/${f.from ?? f.name}`);
    if (b.length !== f.size || sha(b) !== f.sha256) throw new Error(`${f.name} does not match assets.lock.json`);
    writeFileSync(file, b);
  }
  if (f.name === 'people.bin') copyFileSync(file, cache + f.name); else place(f.name, file, f.sha256);
}
for (const stage of STAGES) {
  const name = `${stage}.probes.pack`;
  if (names[name]) continue;
  if (!existsSync(`${cache}${stage}.probes.bin`) && !existsSync(cache + name)) { console.log(`${name} is not released yet; baking it here.`); execFileSync(process.execPath, [at('tools/bake.mjs'), stage, process.env.BAKE_RAYS ?? '256'], { stdio: 'inherit' }); }
  if (existsSync(`${cache}${stage}.probes.bin`)) execFileSync(process.execPath, [at('tools/assets/pack.mjs'), stage], { stdio: 'inherit' });
  place(name, cache + name, sha(readFileSync(cache + name)));
}
// The models are written in seconds and follow every change of the generator, so a local copy is never reused.
const missing = [...STAGES, 'desk', 'robot', 'loose'].filter((stage) => !names[`${stage}.glb`] || (STAGES.includes(stage) && !names[`${stage}.fine.glb`]));
const built = missing.filter((name) => name !== 'loose');
if (built.length) execFileSync(process.execPath, [at('tools/assets/models.mjs'), ...built], { stdio: 'inherit' });
if (missing.includes('loose')) execFileSync(process.execPath, [at('tools/assets/loose.mjs')], { stdio: 'inherit' });
for (const stage of missing) for (const name of [`${stage}.glb`, ...(STAGES.includes(stage) ? [`${stage}.fine.glb`] : [])]) place(name, cache + name, sha(readFileSync(cache + name)));
// Baked light and encoded textures need Blender and the encoder, so they only come from the workflow: from a release, or
// from a trial run whose files were put into assets-cache/ by hand (gh run download <id> -p 'baked-*').
for (const name of [...['rules', 'role', 'filter', 'secret', 'voice', 'tool'].map((x) => `clue.${x}.avif`), ...['prologue', 'office', 'meeting', 'sorting', 'suite', 'dispatch', 'studio', 'canteen', 'street'].map((x) => `chapter.${x}.avif`), 'water.webm', 'rooms.webm', 'ui.webm', ...['title', 'calm', 'calm2', 'work', 'work2', 'tense', 'after'].map((x) => `music.${x}.webm`), 'sounds.json', 'key.avif', 'burst.vat.ktx2', 'burst.tracks.json', 'burst.swept.json', 'burst.swept.pack', 'leaves.leafcolor.ktx2', 'leaves.leafnormal.ktx2', 'desk.leaves.leafcolor.ktx2', 'desk.leaves.leafnormal.ktx2', 'desk.office.pano.ktx2', ...STAGES.flatMap((s) => [`${s}.light.ktx2`, `${s}.pano.ktx2`]), ...Object.values(PATTERNED).flat().flatMap((s) => [`${s}.color.ktx2`, `${s}.normal.ktx2`, `${s}.orm.ktx2`]), ...PATTERNED.office.flatMap((s) => ['color', 'normal', 'orm'].map((kind) => `desk.${s}.${kind}.ktx2`))]) {
  if (names[name]) continue;
  if (!existsSync(cache + name)) throw new Error(`${name} is neither in assets.lock.json nor in assets-cache/. The workflow "assets" makes it.`);
  place(name, cache + name, sha(readFileSync(cache + name)));
}
// Without the scanned things there is less to read, but the game goes on.
for (const name of ['props.glb', ...['photo', 'normal', 'orm'].map((x) => `props.${x}.ktx2`)]) if (!names[name]) { if (existsSync(cache + name)) place(name, cache + name, sha(readFileSync(cache + name))); else console.log(`${name} is not released yet.`); }
// The people of the building and their voices may be used here but not passed on, so they are public only as locked files.
// Without the key the building is empty, and everything else works.
if (process.env.VAULT_KEY || existsSync(at('.vault-key'))) for (const locked of [cache + 'people.bin', at('tools/assets/voices.bin')]) {
  if (!existsSync(locked)) { console.log(`${locked} does not exist yet.`); continue; }
  const open = mkdtempSync(join(tmpdir(), 'people-'));
  execFileSync(process.execPath, [at('tools/vault.mjs'), 'unlock', locked, open], { stdio: 'inherit' });
  for (const name of readdirSync(open)) place(name, join(open, name), sha(readFileSync(join(open, name))));
  rmSync(open, { recursive: true });
} else console.log('VAULT_KEY is missing: nobody walks about in the building.');
// Finer pictures are extras of some rooms and surfaces; a trial run may bring its own.
for (const name of readdirSync(cache)) if (/^[A-Za-z]+\.fine\.\w+\.ktx2$/.test(name) && !names[name]) place(name, cache + name, sha(readFileSync(cache + name)));
for (const [name, data] of [['basis_transcoder.js', transcoder.script()], ['basis_transcoder.wasm', transcoder.wasm()]]) {
  writeFileSync(cache + name, data);
  place(name, cache + name, sha(data));
}
for (const f of readdirSync(out)) if (!Object.values(names).includes(f)) rmSync(out + f);
writeFileSync(at('apps/web/src/engine/baked.gen.json'), `${JSON.stringify(names, null, 2)}\n`);
console.log(`${Object.keys(names).length} assets in place`);
