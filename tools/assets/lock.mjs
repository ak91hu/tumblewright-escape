// Adds the files of a release to assets.lock.json: node tools/assets/lock.mjs <tag> <chapter=regex>...
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const [tag, ...rules] = process.argv.slice(2), path = new URL('../../assets.lock.json', import.meta.url), lock = JSON.parse(readFileSync(path, 'utf8'));
const { assets } = JSON.parse(execFileSync('gh', ['release', 'view', tag, '--repo', lock.repository, '--json', 'assets'], { encoding: 'utf8' }));
for (const rule of rules) {
  const [chapter, pattern] = rule.split('=');
  for (const a of assets.filter((x) => new RegExp(pattern).test(x.name))) {
    const b = Buffer.from(await (await fetch(a.url)).arrayBuffer());
    lock.files = lock.files.filter((f) => f.name !== a.name);
    lock.files.push({ name: a.name, chapter, size: b.length, sha256: createHash('sha256').update(b).digest('hex'), tag });
    console.log(chapter, a.name, b.length);
  }
}
lock.files.sort((a, b) => a.name.localeCompare(b.name));
writeFileSync(path, `${JSON.stringify(lock, null, 2)}\n`);
