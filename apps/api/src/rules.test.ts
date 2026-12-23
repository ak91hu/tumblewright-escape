import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from './app.ts';
import { LIMITS } from './config.ts';
import { config, llm, setup } from './harness.ts';
import { rank } from './session.ts';
import { memoryStore, noArchive } from './store.ts';

const POSTS = ['/session', '/prologue', '/voicemail', '/pair', '/pair/claim', '/unlock', '/helpdesk', '/helpdesk/reset', '/email', '/badge/pickup', '/door', '/robot/submit', '/robot/result', '/continue', '/sorting/start', '/sorting/exam', '/briefing/start', '/briefing/ask', '/briefing/file', '/dispatch/start', '/dispatch/try', '/dispatch/run', '/studio/start', '/studio/print', '/canteen/start', '/canteen/say', '/canteen/swap', '/key/pickup', '/finish', '/hint'];
const GETS = ['/state', '/sorting/photos', '/briefing/pile', '/dispatch/cards'];
const json = { 'content-type': 'application/json' };
/** A server without a session and the raw requests to it. */
const server = () => {
  const app = buildApp({ config, kv: memoryStore(), archive: noArchive, llm });
  return (path: string, body: string, headers: Record<string, string> = {}) => app.request(`/v1${path}`, { method: 'POST', headers: { ...json, ...headers }, body });
};

test('requests that make no sense are refused and never break the server', async () => {
  const raw = server(), sid = (await raw('/session', '{"mode":"game"}')).headers.getSetCookie()[0].split(';')[0];
  for (const path of POSTS) {
    for (const body of ['{', '[]', 'null', '"x"', '7', '{"text":5,"password":[],"pin":{},"code":null,"task":1,"to":1}', '{"__proto__":{"x":1}}', '{"attempt":"0","runs":"goal","photos":{},"values":[],"tasks":7,"docs":"all"}']) {
      const { status } = await raw(path, body, { cookie: sid });
      assert.ok(status < 500, `${path} ${body}: ${status}`);
    }
  }
  for (const path of ['/unlock', '/helpdesk', '/email', '/door', '/robot/submit', '/pair/claim', '/hint', '/briefing/ask', '/dispatch/try', '/studio/print', '/canteen/say']) for (const body of ['{', '[]', 'null', '{}']) assert.equal((await raw(path, body, { cookie: sid })).status, 400, `${path} ${body}`);
});

test('a message that is far too long is not even read', async () => {
  const raw = server(), long = JSON.stringify({ text: 'x'.repeat(200_000) });
  for (const path of ['/helpdesk', '/unlock', '/robot/submit', '/session']) assert.equal((await raw(path, long)).status, 413, path);
  const { call } = await setup();
  assert.equal((await call('POST', '/helpdesk', { text: 'x'.repeat(LIMITS.messageLength + 1) })).status, 400);
});

test('without a session there is nothing to see and nothing to do', async () => {
  const { call, cookies } = await setup();
  for (const sid of ['', 'nobody', '../s', 'x'.repeat(500)]) {
    cookies.sid = sid;
    for (const path of GETS) assert.equal((await call('GET', path)).status, 401, path);
    for (const path of ['/prologue', '/voicemail', '/pair', '/continue', '/sorting/start', '/briefing/start', '/dispatch/start', '/studio/start', '/canteen/start', '/canteen/swap', '/key/pickup', '/finish', '/badge/pickup']) assert.equal((await call('POST', path)).status, 401, path);
  }
});

test('the cookie of the session is out of reach for scripts and other sites', async () => {
  const app = buildApp({ config, kv: memoryStore(), archive: noArchive, llm });
  const cookie = async (origin: string) => (await app.request(`${origin}/v1/session`, { method: 'POST', headers: json, body: '{}' })).headers.getSetCookie()[0];
  const safe = await cookie('https://game.example'), local = await cookie('http://localhost');
  for (const c of [safe, local]) { assert.match(c, /HttpOnly/i); assert.match(c, /SameSite=Lax/i); }
  assert.match(safe, /Secure/i);
  assert.doesNotMatch(local, /Secure/i, 'a local copy runs without a certificate');
});

test('the state never shows what the player has to find out', async () => {
  for (const mode of ['game', 'standalone']) {
    const { call, cookies, kv, state } = await setup(mode), stored = JSON.parse((await kv.get(`s:${cookies.sid}`))!.value);
    await call('POST', '/unlock', { password: state.note });
    const { text, body } = await call('GET', '/state');
    assert.equal(body.state.pin, undefined);
    assert.equal(body.state.fact, undefined);
    for (const [name, secret] of [['id', stored.id], ['seed', stored.courseSeed]]) assert.ok(!text.includes(secret), `${mode}: ${name}`);
    assert.doesNotMatch(text, /"(courseSeed|rewards|wrongPins)"/);
  }
});

test('two games have nothing in common', async () => {
  const kv = memoryStore(), a = await setup('game', llm, kv), b = await setup('game', llm, kv);
  assert.notEqual(a.cookies.sid, b.cookies.sid);
  await a.call('POST', '/unlock', { password: a.state.note });
  assert.equal((await a.call('GET', '/state')).body.state.solved.unlock, true);
  assert.equal((await b.call('GET', '/state')).body.state.solved.unlock, false);
});

test('a page that is opened again goes on with the same game, unless a new one is wanted', async () => {
  const { call, cookies, state } = await setup(), sid = cookies.sid;
  await call('POST', '/unlock', { password: state.note });
  assert.equal((await call('POST', '/session', { mode: 'standalone' })).body.state.solved.unlock, true);
  assert.equal(cookies.sid, sid);
  assert.equal((await call('POST', '/session', { mode: 'game', fresh: true })).body.state.solved.unlock, false);
  assert.notEqual(cookies.sid, sid);
});

test('guessing the password or the code of the door is slowed down', async () => {
  const { call, cookies, kv, state, advance } = await setup(), pin = JSON.parse((await kv.get(`s:${cookies.sid}`))!.value).pin as string, wrong = pin === '000000' ? '111111' : '000000';
  for (let i = 0; i < 3; i++) assert.equal((await call('POST', '/unlock', { password: 'nope' })).body.ok, false);
  assert.equal((await call('POST', '/unlock', { password: state.note })).body.ok, false, 'even the right word has to wait');
  advance(29_000);
  assert.equal((await call('POST', '/unlock', { password: state.note })).body.ok, false);
  advance(1_000);
  assert.equal((await call('POST', '/unlock', { password: state.note })).body.ok, true);
  assert.equal((await call('POST', '/unlock', { password: 'nope' })).body.ok, true, 'an open computer stays open');

  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/door', { pin: wrong })).body.locked, i === 4);
  assert.deepEqual([(await call('POST', '/door', { pin })).body.pinOk, (await call('GET', '/state')).body.state.pin], [false, undefined]);
  advance(30_000);
  const open = (await call('POST', '/door', { pin: `${pin.slice(0, 2)} ${pin.slice(2, 4)}-${pin.slice(4)}` })).body;
  assert.deepEqual([open.pinOk, open.badgeOk, open.state.solved.door], [true, false, false], 'the code alone does not open the door');
});

test('a pairing code runs out, and guessing one is limited', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const { call } = await setup(), late = (await call('POST', '/pair')).body.code, soon = (await call('POST', '/pair')).body.code;
  assert.match(late, /^[A-HJ-NP-Z2-9]{6}$/, 'no letters and digits that look alike');
  t.mock.timers.setTime(Date.now() + (LIMITS.pairMinutes - 1) * 60_000);
  assert.equal((await call('POST', '/pair/claim', { code: soon })).status, 200);
  t.mock.timers.setTime(Date.now() + 61_000);
  assert.equal((await call('POST', '/pair/claim', { code: late })).status, 404);
  const codes = [];
  for (let i = 0; i < 45; i++) codes.push((await call('POST', '/pair/claim', { code: 'AAAAAA' })).status);
  assert.deepEqual([codes[0], codes.at(-1)], [404, 429]);
});

test('a used-up budget stops the assistants, and a new conversation frees the chat', async () => {
  const { call, cookies, kv, state } = await setup(), key = `s:${cookies.sid}`;
  await call('POST', '/unlock', { password: state.note });
  const store = async (change: object) => kv.set(key, JSON.stringify({ ...JSON.parse((await kv.get(key))!.value), ...change }), 60);
  await store({ chatCount: LIMITS.messages });
  assert.equal((await call('POST', '/helpdesk', { text: 'hello' })).body.error, 'message-limit');
  const { chat, chatCount } = (await call('POST', '/helpdesk/reset')).body.state;
  assert.deepEqual([chat.length, chatCount], [1, 0]);
  await store({ llmCalls: LIMITS.llmCalls });
  assert.deepEqual([(await call('POST', '/helpdesk', { text: 'hello' })).status, (await call('POST', '/helpdesk', { text: 'hello' })).body.error], [429, 'budget']);
});

test('insults are turned away before they reach an assistant', async () => {
  const { call, cookies, kv, state } = await setup();
  await call('POST', '/unlock', { password: state.note });
  assert.equal((await call('POST', '/helpdesk', { text: 'Go and kill yourself' })).body.error, 'moderated');
  assert.equal((await call('POST', '/email', { to: 'a@b.example', subject: 'kill yourself', body: 'x' })).body.error, 'moderated');
  assert.equal(JSON.parse((await kv.get(`s:${cookies.sid}`))!.value).llmCalls, 0);
});

test('the rank falls with the time and with the first hint', () => {
  assert.deepEqual([rank(4200, 0), rank(4200, 1), rank(4201, 0), rank(4800, 5), rank(4801, 0), rank(6000, 0), rank(6001, 0)], ['S', 'A', 'A', 'A', 'B', 'B', 'C']);
});
