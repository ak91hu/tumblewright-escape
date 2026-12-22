// Fails when a text of the game contains a name that is not approved in content/glossary.md.
// Every capitalised word of the interface, the prompts, the hints and the painted signs must either be listed there as
// a name or be an ordinary word (content/words.txt and the list in the vault, or a word that also appears in lower case in the same texts).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url), read = (p) => readFileSync(fileURLToPath(new URL(p, root)), 'utf8');
const SOURCES = [
  'apps/web/src/i18n/en.ts', 'apps/web/src/engine/labels.ts', 'apps/web/src/workstation/desktop.tsx', 'apps/web/src/game/director.ts', 'apps/api/src/texts.ts', 'apps/api/src/llm.ts', 'apps/api/src/session.ts',
  ...['facts', 'hints', 'prompts', 'guard', 'opponent', 'briefing', 'clues', 'solutions', 'parcels'].map((f) => `packages/vault/src/${f}.ts`), 'packages/robot-sim/src/source.ts', 'tools/blender/ui/lockscreen.html', 'tools/blender/ui/tvpanel.html', 'tools/blender/scenes/flood.py', 'tools/blender/scenes/scene_office.py', 'tools/blender/scenes/scene_street.py', 'tools/blender/scenes/scene_meeting.py',
];
/** Text inside of quotes; code around it is not checked. HTML files count completely, without their tags. */
function strings(path) {
  const text = read(path);
  if (path.endsWith('.html')) return [text.replace(/<style[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]+>/g, ' ')];
  if (path.endsWith('.py')) return [...text.matchAll(/\btext\([^\n]*?,\s*f?"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
  return [...text.replace(/^import .*$/gm, '').matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2] ?? m[3].replace(/\$\{[^}]*\}/g, ' '));
}
const glossary = read('content/glossary.md'), names = new Set([...glossary.matchAll(/^\|\s*([^|]+?)\s*\|/gm)].flatMap((m) => m[1].split(/[\s.·-]+/)).filter((w) => /^[A-Z]/.test(w)).map((w) => w.toLowerCase()));
const ordinary = new Set(`${read('content/words.txt')} ${read('packages/vault/src/words.txt')}`.split(/\s+/).filter(Boolean)), unknown = new Map(), all = SOURCES.map((p) => [p, strings(p)]);
const lower = new Set(all.flatMap(([, list]) => list).flatMap((s) => s.match(/(?<![\w.#/-])[a-z][a-z'’]+(?![\w(=])/g) ?? []));
// Hungarian texts write few words with a capital, and their names follow the glossary by hand.
for (const [path, list] of all) for (const s of list.filter((x) => !/[áéíóöőúüű]/i.test(x))) for (const [word] of s.matchAll(/(?<![\w#&/.-])[A-Z][A-Za-z]+(?:['’][a-z]+)?/g)) {
  const w = word.toLowerCase().replace(/['’]s$/, '');
  if (names.has(w) || ordinary.has(w) || lower.has(w)) continue;
  if (!unknown.has(w)) unknown.set(w, { word, path, sample: s.slice(0, 70) });
}
if (process.argv.includes('--collect')) {
  // Proposes the missing words; a person decides which of them are names.
  writeFileSync(fileURLToPath(new URL('content/words.new.txt', root)), [...unknown.keys()].sort().join('\n'));
  console.log(`${unknown.size} words written to content/words.new.txt`);
} else if (unknown.size) {
  for (const { word, path, sample } of unknown.values()) console.error(`${path}: "${word}" is neither in content/glossary.md nor in content/words.txt  (${sample.replace(/\s+/g, ' ')})`);
  process.exit(1);
} else console.log(`${all.reduce((n, [, l]) => n + l.length, 0)} texts checked, every name is approved`);
