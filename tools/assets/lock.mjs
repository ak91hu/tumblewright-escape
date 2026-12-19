// Makes assets.lock.json point at the files of a release: node tools/assets/lock.mjs <tag>
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { PATTERNED } from '../../packages/scene/src/index.ts';
const [tag] = process.argv.slice(2), path = new URL('../../assets.lock.json', import.meta.url), { repository } = JSON.parse(readFileSync(path, 'utf8'));
const CHAPTERS = { stairs: 'prologue', office: 'room1', desk: 'room1', robot: 'room2', leaves: 'room1', burst: 'prologue', key: 'room2', street: 'exit' };
const chapterOf = (name) => { const key = name.split('.')[0]; return CHAPTERS[key] ?? CHAPTERS[Object.keys(PATTERNED).find((s) => PATTERNED[s].includes(key))]; };
const { assets } = JSON.parse(execFileSync('gh', ['release', 'view', tag, '--repo', repository, '--json', 'assets'], { encoding: 'utf8' })), files = [];
for (const a of assets) {
  const chapter = chapterOf(a.name);
  if (!chapter) continue;
  const b = Buffer.from(await (await fetch(a.url)).arrayBuffer());
  files.push({ name: a.name, chapter, size: b.length, sha256: createHash('sha256').update(b).digest('hex'), tag });
}
files.sort((a, b) => (a.name < b.name ? -1 : 1));
writeFileSync(path, `${JSON.stringify({ repository, files }, null, 2)}\n`);
for (const c of new Set(files.map((f) => f.chapter))) console.log(c.padEnd(10), (files.filter((f) => f.chapter === c).reduce((n, f) => n + f.size, 0) / 1e6).toFixed(2), 'MB');
