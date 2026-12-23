import { before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Screens } from '@tumblewright/hud';
import { config } from '../../../api/src/harness.ts';
import { createSession, publicState, Rewards } from '../../../api/src/session.ts';
import { Menus } from '../game/menus';
import { game, set } from '../game/store';
import { useSession } from '../session';
import { useSettings } from '../settings';

type Shown = { [K in 'title' | 'settings' | 'casefile' | 'end']: Parameters<Screens[K]>[0] } & { list: { name: string; items: Parameters<Screens['list']>[2] } };
const MINUTE = 60_000, START = Date.now() - 100 * MINUTE;
/** The steps of the story as the server keeps them. */
const STORY: ((s: ReturnType<typeof createSession>, r: Rewards) => void)[] = [
  () => {}, (s) => { s.prologueAt = START + 3 * MINUTE; }, (s, r) => { r.grant(s, 'unlock'); }, (s, r) => { r.grant(s, 'pin'); }, (s, r) => { r.grant(s, 'badge'); }, (s) => { s.badgePicked = true; }, (s, r) => { r.grant(s, 'door'); s.doorAt = START + 15 * MINUTE; },
  (s, r) => { r.grant(s, 'robot'); s.robotAt = START + 25 * MINUTE; }, (s, r) => { r.grant(s, 'sorting'); s.sortingAt = START + 40 * MINUTE; }, (s, r) => { r.grant(s, 'report'); }, (s, r) => { r.grant(s, 'key'); },
  (s, r) => { r.grant(s, 'dispatch'); }, (s, r) => { r.grant(s, 'studio'); }, (s, r) => { r.grant(s, 'canteen'); }, (s) => { s.finishedAt = START + 80 * MINUTE; },
];
const DOOR = 6, ROBOT = 7, SORTING = 8, KEY = 10, DISPATCH = 11, STUDIO = 12, CANTEEN = 13, END = 14;
const shown = {} as Shown, played: unknown[] = [];
let menus: Menus;
const reach = (step: number, change?: (s: ReturnType<typeof createSession>) => void) => {
  const s = createSession('game', START), rewards = new Rewards('test');
  for (const work of STORY.slice(0, step + 1)) work(s, rewards);
  change?.(s);
  useSession.setState({ state: publicState(s, rewards, config, Date.now()), offset: 0 });
};
const show = (menu: 'title' | 'pause' | 'settings' | 'chapters' | 'casefile' | 'end') => { set({ menu }); menus.render(); };

before(() => {
  globalThis.fetch = async () => new Response(JSON.stringify({ code: 'ABC234', expiresAt: Date.now() + 10 * MINUTE }));
  const real = globalThis.setInterval;
  globalThis.setInterval = (() => 0) as never;
  menus = new Menus({} as HTMLElement, { play: (c?: string) => played.push(c ?? 'on'), resume: () => played.push('resume'), title: () => played.push('title') } as never);
  globalThis.setInterval = real;
  menus.screens = {
    title: (m: never) => { shown.title = m; }, settings: (m: never) => { shown.settings = m; }, casefile: (m: never) => { shown.casefile = m; }, end: (m: never) => { shown.end = m; },
    list: (name: string, _: string, items: never) => { shown.list = { name, items }; }, close() {}, onAct: menus.screens.onAct,
  } as unknown as Screens;
});
beforeEach(() => { set({ ready: true, started: false, hasKey: false, error: '', menu: '' }); played.length = 0; });

test('a chapter opens when the one before it is finished, and not earlier', () => {
  const open = STORY.map((_, step) => { reach(step); show('chapters'); return shown.list.items.filter((i) => !i.disabled).length; });
  assert.deepEqual(open.slice(0, 2), [1, 2]);
  open.forEach((n, i) => assert.ok(!i || (n >= open[i - 1] && n <= open[i - 1] + 1), `step ${i} opens ${n - open[i - 1]} chapters`));
  assert.equal(open.at(-1), shown.list.items.length);
  reach(DOOR);
  show('chapters');
  for (const i of shown.list.items) assert.equal(Boolean(i.art), !i.disabled, 'a closed chapter shows no picture');
});

test('the case file always has one chapter in progress, with something to do in it', () => {
  STORY.slice(0, END).forEach((_, step) => {
    reach(step);
    show('casefile');
    const states = shown.casefile.chapters.map((c) => c.state).join(' ');
    assert.match(states, /^(done ?)*now( locked)*$/, `step ${step}: ${states}`);
    const now = shown.casefile.chapters.find((c) => c.state === 'now')!;
    assert.ok(now.steps.some((x) => x.state === 'now'), `step ${step}: ${now.title}`);
  });
  reach(END);
  show('casefile');
  assert.ok(shown.casefile.chapters.every((c) => c.state === 'done'));
});

test('the case file counts what it shows, and offers hints only for what is open', () => {
  STORY.forEach((_, step) => {
    reach(step);
    show('casefile');
    const { tabs, cards, hints } = shown.casefile, count = (id: string) => Number(tabs.find((x) => x.id === id)!.count);
    assert.deepEqual([count('evidence'), count('items')], ['evidence', 'item'].map((kind) => cards.filter((c) => c.kind === kind).length));
    for (const h of hints) assert.ok(h.heading && h.cost && (h.button || h.wait), h.task);
  });
  assert.equal(shown.casefile.hints.length, 0, 'nothing is left to help with');
});

test('the phone is sent to the page of the room that is open', () => {
  const page = (step: number) => { reach(step); show('casefile'); return new URL(shown.casefile.pair.qr.match(/aria-label="([^"]+)"/)![1].replace(/&#(\d+);/g, (_, c) => String.fromCharCode(c))).pathname; };
  assert.deepEqual([2, DOOR, ROBOT, SORTING, KEY, DISPATCH, STUDIO].map(page), ['/prompt-injection/', '/robot/', '/sorting/', '/briefing/', '/dispatch/', '/studio/', '/canteen/']);
});

test('a game that has begun can be continued where it was, a new or a finished one cannot', () => {
  const first = (step: number) => { reach(step); show('title'); return shown.title.items[0]; };
  assert.equal(first(0).act, 'new');
  assert.equal(first(END).act, 'new');
  const places = [1, DOOR, ROBOT, SORTING, KEY, DISPATCH, STUDIO].map((step) => { const i = first(step); assert.equal(i.act, 'continue'); return i.detail!.split(' · ').slice(0, 2).join(' '); });
  assert.equal(new Set(places).size, places.length, places.join(', '));
  set({ ready: false });
  assert.ok(first(1).disabled && !shown.title.items.find((i) => i.act === 'settings')!.disabled, 'settings can be opened while the game loads');
});

test('a new game does not throw away a running one without a question', () => {
  reach(CANTEEN);
  show('title');
  menus.screens.onAct!('new');
  assert.deepEqual([game().menu, played.length], ['confirm', 0]);
  menus.render();
  assert.equal(shown.list.items.length, 2);
  assert.ok(shown.list.items.every((i) => !i.disabled));
  menus.screens.onAct!('back');
  assert.equal(game().menu, 'title');
  reach(0);
  menus.screens.onAct!('new');
  assert.equal(played.length, 1, 'nothing to lose, nothing to ask');
});

test('the last screen splits the time, and names a star only when it was earned', () => {
  reach(END);
  show('end');
  const share = shown.end.parts.reduce((n, p) => n + p.share, 0);
  assert.ok(Math.abs(share - 1) < 0.02, `${share}`);
  assert.equal(shown.end.bonus, undefined);
  assert.equal(shown.end.lessons.length, 8);
  reach(END, (s) => { s.bonus = true; });
  show('end');
  assert.ok(shown.end.bonus);
});

test('every control of the settings stands for a value that exists, and changes it', () => {
  show('settings');
  const { values } = shown.settings;
  for (const c of shown.settings.pages.flatMap((p) => p.controls)) {
    assert.ok(c.key in values && c.label, c.key);
    if (c.type === 'choice') assert.ok(c.options!.some(([id]) => id === String(values[c.key])) && c.options!.every(([, label]) => label), c.key);
    if (c.type === 'range') assert.ok(Number(values[c.key]) >= c.min! && Number(values[c.key]) <= c.max!, c.key);
    if (c.type === 'switch') assert.equal(typeof values[c.key], 'boolean', c.key);
  }
  menus.screens.onAct!('set', { key: 'fov', value: 85 });
  assert.equal(useSettings.getState().fov, 85);
});

test('Escape goes one level up, back to where the menu was opened', () => {
  reach(1);
  set({ menu: 'title' });
  menus.screens.onAct!('credits');
  assert.equal(game().menu, 'credits');
  menus.escape();
  assert.equal(game().menu, 'title');
  set({ menu: 'pause', started: true });
  menus.screens.onAct!('settings');
  menus.escape();
  assert.equal(game().menu, 'pause');
  menus.escape();
  assert.deepEqual(played, ['resume']);
});
