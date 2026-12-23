import { before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { bakedUrl } from '../engine/baked';
import { carry, pieceFor, PLACES, type Ambience } from '../game/ambience';
import { cueOf, near, soundOf, type Cue, type Ui } from '../near';
import { useSettings } from '../settings';
import type { Place } from '../game/store';

const file = (name: string) => new URL(`../../public${bakedUrl(name)}`, import.meta.url), SRC = new URL('../', import.meta.url);
const table = JSON.parse(readFileSync(file('sounds.json'), 'utf8')) as Record<string, Cue>;
const code = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !/testing|i18n/.test(f)).map((f) => readFileSync(new URL(f.replaceAll('\\', '/'), SRC), 'utf8')).join('\n');
const UI: Ui[] = ['move', 'press', 'back', 'on', 'off', 'open', 'close', 'send', 'receive', 'good', 'bad', 'place', 'start', 'type'], PIECES = ['title', 'calm', 'calm2', 'work', 'work2', 'tense', 'after'];
const places = Object.entries(PLACES) as [Ambience, (typeof PLACES)[Ambience]][];
const db = (share: number) => 20 * Math.log10(share), sum = (levels: number[]) => 10 * Math.log10(levels.reduce((n, l) => n + 10 ** (l / 10), 0));
const metres = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Loudness of the air of a place where the player stands. */
const heard = ({ beds, ear }: (typeof PLACES)[Ambience], on: 'loud' | 'small') => sum(beds.map(({ name, gain = 1, at }) => table[name][on] + db(gain * (at ? carry(metres(at, ear)) : 1))));

test('every place has air of its own, and things happen in it', () => {
  const all: Place[] = ['office', 'meeting', 'sorting', 'suite', 'dispatch', 'studio', 'canteen', 'stairs', 'lobby', 'street'];
  for (const p of [...all, 'title', 'flood'] as Ambience[]) assert.ok(PLACES[p]?.beds.length, `${p} is silent`);
  for (const [name, { beds, now }] of places) {
    assert.ok(now.length >= 2, `nothing happens in ${name}`);
    for (const b of beds) assert.ok(table[b.name]?.loop, `${b.name} in ${name} is no loop`);
    for (const h of now) { assert.ok(table[h.name] && !table[h.name].loop, `${h.name} in ${name}`); assert.ok(h.every[0] <= h.every[1] && h.every[0] >= 0.5, `${h.name} in ${name} comes too often`); }
  }
  const mix = places.filter(([n]) => n !== 'title').map(([, s]) => [...s.beds, ...s.now].map((x) => x.name).sort().join());
  assert.equal(new Set(mix).size, mix.length, 'two places sound the same');
});

test('the air of every place can be heard, on the speaker of a phone as well, and drowns nothing', () => {
  for (const [name, scene] of places) {
    const full = heard(scene, 'loud'), small = heard(scene, 'small');
    assert.ok(full > -31 && full < -18, `${name}: ${full.toFixed(1)} LUFS`);
    assert.ok(small > -33, `${name} on a small speaker: ${small.toFixed(1)} LUFS`);
  }
});

test('what happens in a place stands out of its air, and never startles', () => {
  for (const [name, scene] of places) for (const { name: what, gain = 1, at } of scene.now) {
    const middle = at && at[0].map((v, i) => (v + at[1][i]) / 2), level = table[what].loud + db(gain * (middle ? carry(metres(middle, scene.ear)) : 1)), air = heard(scene, 'loud');
    assert.ok(level > air - 12, `${what} in ${name} is lost: ${level.toFixed(1)} in ${air.toFixed(1)} LUFS`);
    assert.ok(level < -14, `${what} in ${name} is too loud: ${level.toFixed(1)} LUFS`);
  }
});

test('each group of sounds has the loudness that players expect', () => {
  const between = (names: string[], low: number, high: number) => { for (const n of names) assert.ok(table[n].loud >= low && table[n].loud <= high, `${n}: ${table[n].loud} LUFS`); };
  between(['carpet', 'tile', 'stone', 'wood', 'wet'], -25, -19);
  between(['latch', 'doorGlass', 'doorHeavy', 'doorLocked', 'unlock', 'grille', 'safe', 'keys', 'phone', 'ok', 'item', 'bad'], -21, -12);
  between(['uiPress', 'uiBack', 'uiOn', 'uiOff', 'uiOpen', 'uiClose', 'uiSend', 'uiReceive', 'uiPlace'], -26, -18);
  between(PIECES, -27, -20);
  // Only the heartbeat may be missing on a phone.
  for (const [name, { small }] of Object.entries(table)) assert.ok(small > -34 || name === 'heart', `${name} is lost on a small speaker: ${small} LUFS`);
  for (const [name, { loud }] of Object.entries(table)) assert.ok(loud < -9, `${name} hurts: ${loud} LUFS`);
});

test('no sound is missing, and none is carried along for nothing', () => {
  const played = [...code.matchAll(/sound\.(?:play|loop)\((?:[^'"()]*\? )?'(\w+)'(?: : '(\w+)')?/g), ...code.matchAll(/this\.(?:play|loop)\((?:[^'"()]*\? )?'(\w+)'(?: : '(\w+)')?/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean);
  const known = new Set([...played, ...places.flatMap(([, s]) => [...s.beds, ...s.now].map((x) => x.name)), ...UI.map(cueOf), ...PIECES, 'carpet', 'tile', 'stone', 'wood', 'wet', ...['Hello', 'Move', 'Turn', 'Crash', 'Goal'].map((k) => `robot${k}`)]);
  for (const name of known) assert.ok(table[name], `${name} does not exist`);
  for (const name of Object.keys(table)) assert.ok(known.has(name) || code.includes(`'${name}'`), `${name} is never played`);
  for (const name of UI) assert.ok(code.includes(`'${name}'`) || code.includes(`"${name}"`), `${name} is never used`);
});

test('the places of the sounds lie one after the other inside of their files', () => {
  const ends = new Map<string, number>();
  for (const [name, { file: f, takes, loop }] of Object.entries(table)) {
    assert.ok(loop ? takes.length === 1 : takes.length > 0, name);
    for (const [start, length] of takes) { assert.ok(length > 0.02 && start >= (ends.get(f) ?? 0), `${name} at ${start}`); ends.set(f, start + length); }
  }
  for (const f of ends.keys()) assert.ok(readFileSync(file(`${f}.webm`)).length > 5000, f);
  // What repeats all the time needs more than one take.
  for (const name of ['carpet', 'tile', 'stone', 'wood', 'wet', 'type', 'drip', 'bird', 'uiPress']) assert.ok(table[name].takes.length > 2, name);
});

test('every piece of music is a whole one, not a short phrase that comes round again', () => {
  for (const name of PIECES) {
    const { loop, takes: [[, length]] } = table[name];
    assert.ok(!loop && length > 80 && length < 240, `${name}: ${length} s`);
  }
});

test('the music follows the story, and leaves the print studio to the radio', () => {
  const now = { started: true, menu: '', place: 'office', mode: 'walk' } as const;
  assert.equal(pieceFor({ ...now, started: false, menu: 'title' }), 'title');
  assert.equal(pieceFor(now), 'calm');
  assert.equal(pieceFor({ ...now, mode: 'seat' }), 'work');
  assert.equal(pieceFor({ ...now, place: 'prologue', mode: 'swim' }), 'tense');
  assert.equal(pieceFor({ ...now, place: 'suite', mode: 'desk', hurry: true }), 'tense');
  assert.equal(pieceFor({ ...now, place: 'studio', mode: 'studio' }), undefined);
  assert.ok(PLACES.studio.beds.some((b) => b.name === 'radio'));
  assert.equal(pieceFor({ ...now, place: 'street' }), 'after');
  assert.equal(pieceFor({ ...now, menu: 'end', place: 'street' }), 'after');
  assert.equal(pieceFor({ ...now, menu: 'pause' }), 'calm', 'a pause changes nothing');
});

// ---------------------------------------------------------------- the player of menus, pages and music
const element = (attributes: Record<string, string> = {}, more: object = {}) => ({ dataset: {}, getAttribute: (n: string) => attributes[n] ?? null, ...more }) as unknown as HTMLElement;

test('every control answers with what it does', () => {
  assert.equal(soundOf(element()), 'press');
  assert.equal(soundOf(element({ role: 'switch', 'aria-checked': 'true' })), 'off');
  assert.equal(soundOf(element({ role: 'switch', 'aria-checked': 'false' })), 'on');
  assert.equal(soundOf(element({}, { type: 'checkbox', checked: true })), 'on');
  assert.equal(soundOf(element({ 'aria-expanded': 'false' })), 'open');
  assert.equal(soundOf(element({ 'aria-expanded': 'true' })), 'close');
  for (const [act, is] of [['back', 'back'], ['resume', 'back'], ['continue', 'start'], ['chapter', 'start'], ['settings', 'press']]) assert.equal(soundOf(element({}, { dataset: { act } })), is);
  assert.equal(soundOf(element({}, { dataset: { sound: 'place' } })), 'place');
  assert.equal(soundOf(element({}, { dataset: { sound: '' } })), undefined);
});

const started: { offset: number; loop: boolean }[] = [], sources: { context: Context; onended?: () => void }[] = [], fetched: string[] = [], gains: { level: number }[] = [];
let clock = 0;
class Context {
  currentTime = 0; state = 'running'; destination = {};
  resume() { this.state = 'running'; } suspend() { this.state = 'suspended'; }
  createGain() { const g = { level: 1 }; gains.push(g); const set = (v: number) => { g.level = v; }; return { gain: { get value() { return g.level; }, set value(v) { set(v); }, setTargetAtTime: set, setValueAtTime: set, linearRampToValueAtTime: set, cancelScheduledValues() {} }, connect: (n: unknown) => n }; }
  createBufferSource() { const src = { context: this, loop: false, connect: (n: unknown) => n, stop() {}, start(_: number, offset: number) { started.push({ offset, loop: src.loop }); } }; sources.push(src); return src; }
}
const settle = () => new Promise((r) => setTimeout(r, 5));
before(async () => {
  Object.assign(globalThis, { AudioContext: Context, OfflineAudioContext: class { decodeAudioData() { return Promise.resolve({}); } }, fetch: async (url: string) => { fetched.push(url); return new Response(JSON.stringify(table)); } });
  performance.now = () => clock;
  await near.load();
});
beforeEach(() => { clock += 1000; started.length = 0; });

test('before the first click there is silence, and no error', () => {
  near.ui('press');
  near.music('title');
  assert.equal(started.length, 0);
});

test('the title piece begins with the first click, and another one takes over', async () => {
  near.wake();
  await settle();
  assert.deepEqual(started.map((s) => s.loop), [false]);
  assert.ok(fetched.some((u) => u.includes('music.title')) && !fetched.some((u) => u.includes('music.calm')), 'only the piece that plays is downloaded');
  near.music('calm');
  near.music('calm');
  await settle();
  assert.equal(started.length, 2);
  assert.ok(fetched.some((u) => u.includes('music.calm')));
});

test('a mood that comes back goes on where it was left, and its next piece follows', async () => {
  near.music('title');
  await settle();
  near.music('calm');
  await settle();
  sources.at(-1)!.context.currentTime += 50;
  near.music('title');
  await settle();
  near.music('calm');
  await settle();
  assert.equal(started.at(-1)!.offset, table.calm.takes[0][0] + 50);
  assert.ok(!fetched.some((u) => u.includes('music.calm2')));
  const { setTimeout: wait } = globalThis;
  globalThis.setTimeout = ((run: () => void) => wait(run, 0)) as typeof setTimeout;
  sources.at(-1)!.onended!();
  globalThis.setTimeout = wait;
  await settle();
  assert.ok(fetched.some((u) => u.includes('music.calm2')));
  assert.equal(started.at(-1)!.offset, table.calm2.takes[0][0]);
});

test('one click is one sound, but the result of it is never swallowed', () => {
  near.ui('press');
  near.ui('close');
  assert.equal(started.length, 1);
  near.ui('good');
  assert.equal(started.length, 2);
  clock += 100;
  near.ui('press');
  assert.equal(started.length, 3);
});

test('two clicks in a row never sound exactly alike', () => {
  let last = -1;
  for (let i = 0; i < 40; i++) { clock += 100; near.ui('press'); assert.notEqual(started.at(-1)!.offset, last); last = started.at(-1)!.offset; }
});

test('whoever turns the music off does not download it', async () => {
  const { set } = useSettings.getState();
  set({ music: 0 });
  near.music('work');
  await settle();
  assert.ok(!fetched.some((u) => u.includes('music.work')));
  set({ music: 0.6 });
  await settle();
  assert.ok(fetched.some((u) => u.includes('music.work')), 'it comes as soon as it is wanted');
});

test('the music steps back in a pause and while somebody speaks, and the volume rules over all', () => {
  const { set } = useSettings.getState(), [ui, music] = gains, full = music.level;
  near.quiet(true);
  const paused = music.level;
  assert.ok(paused < full && paused > 0);
  near.spoken(true);
  assert.ok(music.level < paused);
  near.quiet(false); near.spoken(false);
  assert.equal(music.level, full);
  set({ volume: 0 });
  assert.ok(ui.level === 0 && music.level === 0);
  set({ volume: 0.7 });
  assert.equal(music.level, full);
});
