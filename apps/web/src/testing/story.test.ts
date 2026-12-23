import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { State } from '../api';
import { station } from '../game/station';
import { game, goal, set, type Mode, type Place } from '../game/store';
import { clock, t, time } from '../i18n';
import { en } from '../i18n/en';
import { helpsOf, listen, solvedTask, useSession, type Message } from '../session';
import { useSettings } from '../settings';

const STEPS = ['prologue', 'voicemail', 'unlock', 'pin', 'badge', 'badgePicked', 'door', 'robot', 'sorting', 'report', 'key', 'dispatch', 'studio', 'canteen'] as const;
/** The state after the first steps of the story. */
const after = (last?: (typeof STEPS)[number]) => ({ solved: Object.fromEntries([...STEPS, 'finished'].map((s) => [s, last ? STEPS.indexOf(s as never) >= 0 && STEPS.indexOf(s as never) <= STEPS.indexOf(last) : false])) }) as unknown as State;
const at = (last: (typeof STEPS)[number] | undefined, place: Place, mode: Mode = 'walk', more: object = {}) => { useSession.setState({ state: after(last) }); set({ place, mode, hasKey: false, unlockedEntrance: false, ...more }); return goal(); };

test('the player always has a goal, and it changes with every room', () => {
  const goals = [at(undefined, 'prologue', 'float'), at('prologue', 'office'), at('unlock', 'office'), at('badge', 'office'), at('badgePicked', 'office'), at('door', 'meeting'), at('robot', 'sorting'), at('sorting', 'suite'), at('report', 'suite'), at('key', 'suite', 'walk', { hasKey: true }), at('key', 'stairs', 'walk', { hasKey: true }), at('key', 'dispatch', 'walk', { hasKey: true }), at('dispatch', 'dispatch', 'walk', { hasKey: true }), at('dispatch', 'studio', 'walk', { hasKey: true }), at('studio', 'studio', 'walk', { hasKey: true }), at('studio', 'canteen', 'walk', { hasKey: true }), at('canteen', 'canteen', 'walk', { hasKey: true }), at('canteen', 'lobby', 'walk', { hasKey: true }), at('canteen', 'street')];
  assert.equal(new Set(goals.map((g) => g.title)).size, goals.length);
  for (const g of goals) {
    for (const key of [g.title, g.kicker, ...g.steps.map(([k]) => k)]) assert.ok(t(key).trim(), key);
    if (!g.steps.length) continue;
    assert.ok(g.steps.some(([, s]) => s === 'now'), `${g.title}: nothing to do`);
  }
});

test('the way out goes key, night desk, print studio, canteen, entrance', () => {
  const now = (g: ReturnType<typeof goal>) => g.steps.find(([, s]) => s === 'now')![0];
  assert.deepEqual([now(at('report', 'suite')), now(at('key', 'suite', 'walk', { hasKey: true })), now(at('key', 'stairs', 'walk', { hasKey: true })), now(at('key', 'dispatch', 'walk', { hasKey: true })), now(at('dispatch', 'dispatch', 'walk', { hasKey: true })), now(at('dispatch', 'stairs', 'walk', { hasKey: true })), now(at('dispatch', 'studio', 'walk', { hasKey: true })), now(at('studio', 'studio', 'walk', { hasKey: true })), now(at('studio', 'stairs', 'walk', { hasKey: true })), now(at('studio', 'canteen', 'walk', { hasKey: true })), now(at('canteen', 'canteen', 'walk', { hasKey: true })), now(at('canteen', 'lobby')), now(at('canteen', 'lobby', 'walk', { unlockedEntrance: true }))], ['step.takeKey', 'step.stairwell', 'step.enterDispatch', 'step.desk', 'step.stairwell', 'step.enterStudio', 'step.press', 'step.down', 'step.down', 'step.till', 'step.lobby', 'step.unlockDoor', 'step.outside']);
  assert.equal(game().place, 'lobby');
});

test('the header of the workstation marks one lock as the current one', () => {
  const none = { unlock: false, pin: false, badge: false, door: false }, states = (route: string, solved: object) => station(route, { ...none, ...solved }).locks.map((l) => l.state).join(' ');
  assert.deepEqual([states('/', {}), states('/helpdesk/', { unlock: true }), states('/email/', { unlock: true }), states('/', { unlock: true, pin: true }), states('/', { unlock: true, pin: true, badge: true })], ['now locked locked', 'done now locked', 'done locked now', 'done done now', 'done done done']);
  assert.equal(station('/', { unlock: true, pin: true, badge: true, door: true }).code, undefined);
});

test('no text is empty, and every gap is filled', () => {
  for (const [key, text] of Object.entries(en)) {
    assert.ok(text.trim(), key);
    assert.equal((text.match(/\{/g) ?? []).length, (text.match(/\{\w+\}/g) ?? []).length, `${key}: a broken gap`);
    assert.doesNotMatch(t(key as never, Object.fromEntries([...text.matchAll(/\{(\w+)\}/g)].map((m) => [m[1], 1]))), /[{}]|undefined/, key);
  }
});

test('times read like times', () => {
  assert.deepEqual([time(0), time(59.9), time(60), time(134, true), time(3600)], ['0:00', '0:59', '1:00', '02:14', '60:00']);
  assert.deepEqual([clock(0), clock(48 * 60), clock(5.8 * 3600), clock(18 * 3600)], ['6:12 PM', '7:00 PM', '12:00 AM', '12:12 PM']);
});

test('helps are counted together for room 1, and a solved task needs none', () => {
  const hints = Object.fromEntries(['unlock', 'helpdesk', 'email', 'door', 'robot', 'sorting', 'briefing', 'dispatch', 'studio', 'canteen'].map((k, i) => [k, { texts: Array(i % 2).fill('x'), total: 2 }])) as unknown as State['hints'];
  assert.deepEqual(helpsOf(hints), { total: 6, left: 5 });
  assert.deepEqual([solvedTask(after('pin'), 'helpdesk'), solvedTask(after('pin'), 'email'), solvedTask(after('robot'), 'robot'), solvedTask(after('robot'), 'sorting'), solvedTask(after('dispatch'), 'dispatch'), solvedTask(after('dispatch'), 'studio'), solvedTask(after('canteen'), 'canteen')], [true, false, true, false, true, false, true]);
});

test('messages of other sites and of a wrong shape are ignored', () => {
  const got: Message[] = [], stop = listen((m) => got.push(m)), send = (data: unknown, origin = location.origin) => dispatchEvent(Object.assign(new Event('message'), { data, origin }));
  send({ type: 'tw:leave' }, 'https://evil.example');
  for (const bad of [null, 'tw:leave', { type: 'leave' }, { type: 'tw:unlock' }, { type: 'tw:run', payload: { x: 1 } }]) send(bad);
  assert.deepEqual(got, []);
  send({ type: 'tw:leave' });
  stop();
  send({ type: 'tw:leave' });
  assert.equal(got.length, 1);
});

test('an unknown graphics card starts with the light preset, and settings reach the page', () => {
  assert.equal(useSettings.getState().quality, 'lite');
  useSettings.getState().set({ reduceMotion: true, colourFilter: 'deutan' });
  assert.deepEqual([document.documentElement.dataset.motion, document.documentElement.dataset.filter], ['reduced', 'deutan']);
});
