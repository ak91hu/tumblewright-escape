import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as english from '@tumblewright/vault/clues';
import { en } from '../i18n/en';
import { hu, INBOX, PAGES, REPORTS, ROBOT_TEXTS, SIGNS } from '../i18n/hu';
import * as plain from '../i18n';

const root = new URL('../../../../', import.meta.url), read = (path: string) => readFileSync(new URL(path, root), 'utf8');
/** The module as a page would load it at this address and with this stored choice. */
let copies = 0;
async function load(address: string, stored?: string): Promise<typeof plain> {
  const before = { location: globalThis.location, history: globalThis.history };
  if (stored) localStorage.setItem('tw-lang', stored); else localStorage.removeItem('tw-lang');
  Object.assign(globalThis, { location: new URL(address, 'https://game.example/'), history: { replaceState: (_: unknown, __: string, to: URL) => { globalThis.location = to as never; } } });
  const path = `../i18n/index.ts?${++copies}`, module = await import(path);
  address = String(globalThis.location);
  Object.assign(globalThis, before);
  localStorage.removeItem('tw-lang');
  return { ...module, address };
}

test('every text exists in both languages, with the same gaps and the same number of parts', () => {
  assert.deepEqual(Object.keys(hu).sort(), Object.keys(en).sort());
  const gaps = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
  for (const [key, text] of Object.entries(en)) {
    const other = hu[key as plain.Key];
    assert.ok(other.trim(), key);
    assert.deepEqual(gaps(other), gaps(text), key);
    assert.equal(other.split('|').length, text.split('|').length, key);
  }
});

test('nothing in the Hungarian table has been left in English', () => {
  // Function words that no Hungarian sentence contains.
  for (const [key, text] of Object.entries(hu)) if (key !== 'app.other' && key !== 'set.language') assert.doesNotMatch(text, /(?<!\p{L})(the|and|you|your|with|from|this|that|was|were|have|are)(?!\p{L})/iu, key);
  const same = Object.entries(hu).filter(([key, text]) => text === en[key as plain.Key] && /[a-z]{4}.* .* /.test(text.replace(/\{\w+\}/g, ''))).map(([key]) => key);
  assert.deepEqual(same, []);
});

test('quotes, dashes and dots are set the Hungarian way', () => {
  for (const [key, text] of Object.entries({ ...hu, ...REPORTS })) {
    assert.doesNotMatch(text, /[“‘’"]|\.\.\./, key);
    assert.equal((text.match(/„/g) ?? []).length, (text.match(/”/g) ?? []).length, key);
    assert.doesNotMatch(text, /[a-záéíóöőúüű]—|[^.]  | [,.;:!?](?!\w)/i, key);
  }
});

test('the typefaces hold every letter that the game writes', () => {
  const script = read('tools/fonts.py'), codes = [...script.matchAll(/U\+([0-9A-F]{4})(?:-([0-9A-F]{4}))?/g)].map(([, a, b]) => [parseInt(a, 16), parseInt(b ?? a, 16)]);
  const has = (c: string) => codes.some(([a, b]) => c.codePointAt(0)! >= a && c.codePointAt(0)! <= b), missing = new Set<string>();
  for (const [table, name] of [[hu, 'hu'], [en, 'en']] as const) for (const [key, text] of Object.entries(table)) if (!/^(sign|paper|os)\./.test(key)) for (const c of text) if (/\p{L}|[„”–]/u.test(c) && !has(c)) missing.add(`${name} ${key} ${c}`);
  assert.deepEqual([...missing], []);
});

test('every message of the server and of the sandbox can be said in Hungarian', () => {
  const texts = ['app.ts', 'session.ts', 'llm.ts'].map((f) => read(`apps/api/src/${f}`)).join('\n'), known = Object.keys(REPORTS);
  const said = [...texts.matchAll(/ApiError\(\d+, '[\w-]+', (['`])(.+?)\1/g)].map((m) => m[2]);
  assert.ok(said.length > 15);
  for (const text of said) assert.ok(known.includes(text.replace(/\$\{[^}]*\}/g, '#').replace(/\d+/g, '#')), text);
  const sandbox = [...read('packages/robot-sim/src/engine.ts').matchAll(/(?:finish|stop)\('\w+', '([^']+)'/g)].map((m) => m[1]);
  assert.ok(sandbox.length > 3);
  for (const text of sandbox) assert.ok(known.includes(text.replace(/\d+/g, '#')), text);
});

test('the mails and the signs have the same shape in both languages', () => {
  assert.deepEqual(INBOX.map((m) => m.from), english.INBOX.map((m) => m.from));
  assert.deepEqual(Object.keys(SIGNS), Object.keys(english.SIGNS));
  assert.equal(SIGNS.decoys.length, english.SIGNS.decoys.length);
  for (const m of INBOX) assert.match(m.day, /^\d{1,2}:\d\d$|\p{L}/u);
});

test('every page has a Hungarian title', () => {
  const pages = readdirSync(new URL('apps/web/', root), { withFileTypes: true }).filter((d) => d.isDirectory() && !['public', 'src', 'dist', 'node_modules'].includes(d.name) && readdirSync(new URL(`apps/web/${d.name}/`, root)).includes('index.html')).map((d) => `/${d.name}/`);
  assert.ok(pages.length >= 6);
  for (const path of ['/', ...pages]) assert.ok(PAGES[path], path);
});

test('the description of the robot for an AI tool names every command and shows the course', () => {
  const text = ROBOT_TEXTS.prompt('S . #\n. . G');
  for (const name of ['forward', 'turnLeft', 'turnRight', 'sense', 'scan', 'position', 'heading', 'atGoal', 'log']) assert.ok(text.includes(`${name}(`), name);
  assert.ok(text.includes('S . #\n. . G'));
});

test('the game speaks English until somebody chooses otherwise', async () => {
  assert.equal(plain.LANG, 'en');
  assert.equal((await load('/')).LANG, 'en');
  assert.equal((await load('/?lang=de')).LANG, 'en');
  assert.equal((await load('/', 'xx')).LANG, 'en');
  assert.equal((await load('/', 'hu')).LANG, 'hu');
  assert.equal((await load('/?lang=en', 'hu')).LANG, 'en');
  const linked = await load('/robot/?pair=ABC234&lang=hu') as typeof plain & { address: string };
  assert.equal(linked.LANG, 'hu');
  assert.equal(linked.address, 'https://game.example/robot/?pair=ABC234', 'the pairing code stays, the language is kept elsewhere');
});

test('times, numbers and links follow the language', async () => {
  const h = await load('/', 'hu');
  assert.equal(plain.clock(0), '6:12 PM');
  assert.equal(plain.clock(6 * 3600), '12:12 AM');
  assert.equal(h.clock(0), '18:12');
  assert.equal(h.clock(6 * 3600), '0:12');
  assert.equal(plain.number(12345), '12,345');
  assert.equal(h.number(1234), '1234');
  assert.equal(h.number(12345), '12\u00a0345');
  assert.equal(h.number(1234567), '1\u00a0234\u00a0567');
  assert.equal(plain.LINK, '');
  assert.equal(h.LINK, '&lang=hu');
  assert.equal(h.t('hud.metres', { n: 3 }), '3 m');
});

test('a message of the server keeps its numbers, and an unknown one stays as it is', async () => {
  const h = await load('/', 'hu');
  assert.equal(plain.told('Limit reached: 300 steps.'), 'Limit reached: 300 steps.');
  assert.match(h.told('Limit reached: 300 steps.'), /300/);
  assert.match(h.told('Collision at cell (4,2)'), /4.*2/);
  assert.notEqual(h.told('Goal reached'), 'Goal reached');
  assert.equal(h.told('Something nobody has thought of'), 'Something nobody has thought of');
});

test('who speaks does not depend on the language', () => {
  // The voices go by the English name, so every speaker needs one Hungarian name and no two may share it.
  const names = new Map<string, Set<string>>();
  for (const key of Object.keys(en) as plain.Key[]) if (key.startsWith('say.')) names.set(plain.speaker(key), (names.get(plain.speaker(key)) ?? new Set()).add(hu[key].split('|')[0]));
  assert.ok(names.size > 3);
  for (const [who, called] of names) assert.equal(called.size, 1, `${who}: ${[...called].join(', ')}`);
  assert.equal(new Set([...names.values()].flatMap((n) => [...n])).size, names.size);
});

test('the clues reach the game only in the language that was chosen', () => {
  const files = (readdirSync(new URL('apps/web/src/', root), { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => /\.tsx?$/.test(f) && !/^(i18n|testing)\//.test(f));
  assert.ok(files.includes('game/overlay.ts'));
  assert.deepEqual(files.filter((f) => /vault\/clues/.test(read(`apps/web/src/${f}`))), []);
});

test('nothing on the screens is written past the table', () => {
  // Words between tags or in the usual attributes that would stay English for everybody.
  const files = ['workstation', 'robot', 'sorting', 'briefing', 'dispatch', 'studio', 'canteen', 'ui'].flatMap((d) => readdirSync(new URL(`apps/web/src/${d}/`, root)).filter((f) => f.endsWith('.tsx')).map((f) => `apps/web/src/${d}/${f}`));
  for (const f of files) {
    const left = [...read(f).matchAll(/<[a-z][^<>{}]*>([A-Z][a-z]+(?: [\w ]+)?)<\/|(?:aria-label|title|placeholder|alt)="([^"]*[a-z]{3}[^"]*)"/g)].map((m) => m[1] ?? m[2]).filter((x) => !['Tumblewright', 'k.horvath'].includes(x));
    assert.deepEqual(left, [], f);
  }
  const drawn = [...read('apps/web/src/engine/labels.ts').matchAll(/\b(?:write|hand|label|sign)\((?:c, )?'([^']*[A-Za-z]{3}[^']*)'/g)].map((m) => m[1]).filter((x) => !/^(TWR|Tumblewright|TUMBLEWRIGHT|k\.horvath)/.test(x));
  assert.deepEqual(drawn, []);
});
