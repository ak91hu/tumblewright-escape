import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import type { State } from '../api';
import * as audio from '../game/audio';
import { game, say } from '../game/store';
import { elapsed } from '../elapsed';
import { open, refresh, serverNow, setState, useSession } from '../session';
import { useSettings } from '../settings';
import { qrSvg } from '../ui/qr';

const state = (more: object = {}) => ({ now: Date.now(), solved: { finished: false }, createdAt: Date.now(), penalty: 0, elapsed: 0, ...more }) as unknown as State;
const real = globalThis.fetch;
let asked: string[] = [], answers: [number, object][] = [];
/** The silent stand-in of browser.mjs writes down what would be heard. */
const { said } = audio as unknown as { said: [string, string][] };
beforeEach(() => {
  asked = []; answers = [];
  globalThis.fetch = async (path, init) => { asked.push(`${path} ${init?.body ?? ''}`.trim()); const [status, body] = answers.shift() ?? [500, {}]; return new Response(JSON.stringify(body), { status }); };
  globalThis.history = { replaceState: (_: unknown, __: string, url: URL) => { location.href = String(url); } } as unknown as History;
  useSession.setState({ state: undefined, error: undefined, offset: 0 });
  location.href = 'https://game.example/';
});
afterEach(() => { globalThis.fetch = real; });

test('a pairing code joins the other device and leaves the address bar', async () => {
  location.href = 'https://game.example/robot/?pair=ABC234';
  answers.push([200, { state: state() }]);
  await open('standalone');
  assert.deepEqual([asked, location.href], [['/v1/pair/claim {"code":"ABC234"}'], 'https://game.example/robot/']);
});

test('an old pairing code starts a game of its own, any other trouble is reported', async () => {
  location.href = 'https://game.example/?pair=OLD234';
  answers.push([404, { error: 'bad-code', message: 'gone' }], [200, { state: state() }]);
  await open('game');
  assert.deepEqual([asked.length, location.href, useSession.getState().error], [2, 'https://game.example/', undefined]);
  location.href = 'https://game.example/?pair=ABC234';
  answers.push([429, { error: 'rate-limit', message: 'slowly' }]);
  await assert.rejects(open('game'), /slowly/);
  assert.equal(useSession.getState().error, 'slowly');
  assert.match(location.href, /pair=ABC234/, 'the code can be tried again');
});

test('a lost connection keeps the last state', async () => {
  const kept = state({ note: 'x' });
  setState(kept);
  await refresh();
  assert.equal(useSession.getState().state, kept);
});

test('times follow the clock of the server, and the time of a finished game stands still', () => {
  setState(state({ now: Date.now() + 90_000 }));
  assert.ok(Math.abs(serverNow() - Date.now() - 90_000) < 50);
  assert.equal(elapsed(state({ createdAt: 0, penalty: 120 }), 60_000), 180);
  assert.equal(elapsed(state({ createdAt: 0, elapsed: 77, solved: { finished: true } }), 60_000), 77);
});

test('lines follow each other, a new one takes over, and every speaker has a voice', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  said.length = 0;
  useSettings.getState().set({ speakers: true });
  say('say.voicemail1', 'say.robotHello');
  const first = game().subtitle!;
  assert.match(first.who!, /Kate/);
  t.mock.timers.tick(1800 + first.text.length * 62);
  assert.equal(game().subtitle!.who, 'Robot');
  useSettings.getState().set({ speakers: false });
  say('say.memo1');
  assert.equal(game().subtitle!.who, undefined);
  t.mock.timers.tick(60_000);
  assert.equal(game().subtitle, undefined);
  assert.deepEqual(said.map(([who]) => who), ['kate', 'robot', 'director']);
});

test('the code for the camera of a phone is square, and its address cannot break out of the page', () => {
  const svg = qrSvg('https://game.example/studio/?pair="><script>');
  assert.doesNotMatch(svg, /<script|"">/);
  const [, w, h] = svg.match(/viewBox="-2 -2 (\d+) (\d+)"/)!;
  assert.ok(w === h && Number(w) > 20);
  assert.ok((svg.match(/h1v1h-1z/g) ?? []).length > 200);
});
