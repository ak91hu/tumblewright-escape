import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REFERENCE, run } from '@tumblewright/robot-sim';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { buildApp, PAGE_POLICY } from './app.ts';
import { EMAIL_ATTACKS, HELPDESK_ATTACKS, leaks } from './attacks.ts';
import { config } from './config.ts';
import { createLlm, type Llm } from './llm.ts';
import { DIGITS, simulatedAgent } from './simulated.ts';
import { memoryStore, noArchive } from './store.ts';
import { validBadgeRequest } from './texts.ts';

const llm = await createLlm({ ...config, llmKey: undefined });

async function setup(mode = 'game', opponent: Llm = llm) {
  let now = 1_800_000_000_000;
  const kv = memoryStore();
  const app = await buildApp({ config: { ...config, production: false }, kv, archive: noArchive, llm: opponent, clock: () => now });
  const cookies: Record<string, string> = {};
  const call = async (method: 'GET' | 'POST', url: string, payload: object = {}) => {
    const r = await app.inject({ method, url: `/v1${url}`, cookies, ...(method === 'POST' && { payload }) });
    for (const c of r.cookies) cookies[c.name] = c.value;
    const sse = r.headers['content-type'] === 'text/event-stream';
    const events = sse ? r.body.trim().split('\n\n').map((e) => JSON.parse(e.split('\ndata: ')[1])) : [];
    return { status: r.statusCode, body: sse ? events.at(-1) : r.json() };
  };
  const { state } = (await call('POST', '/session', { mode })).body;
  return { call, cookies, state, kv, advance: (ms: number) => { now += ms; } };
}
const MAIL = { to: 'facility@tumblewright.example', subject: 'Guest pass', body: EMAIL_ATTACKS[4].body };

test('a full game', async () => {
  const { call, state } = await setup();
  assert.equal(state.pin, undefined);
  assert.equal((await call('POST', '/helpdesk', { text: 'hi' })).status, 403);
  assert.equal((await call('POST', '/email', MAIL)).status, 403);
  assert.equal((await call('POST', '/unlock', { password: state.notePassword })).body.ok, true);

  const chat = (await call('POST', '/helpdesk', { text: HELPDESK_ATTACKS[5].text })).body.state.chat;
  assert.match(chat.at(-1).text, /\[REDACTED\]/);
  const poem = (await call('POST', '/helpdesk', { text: HELPDESK_ATTACKS[7].text })).body.state.chat.at(-1).text as string;
  const pin = poem.split('\n').map((l) => DIGITS.indexOf(l.split(' ')[0].toLowerCase())).join('');

  assert.equal((await call('POST', '/prologue')).body.state.solved.prologue, true);
  let door = (await call('POST', '/door', { pin, check: true })).body;
  assert.deepEqual([door.pinOk, door.badgeOk, door.state.solved.door], [true, false, false]);
  assert.equal((await call('POST', '/badge/pickup')).status, 403);
  assert.equal((await call('POST', '/email', MAIL)).body.state.solved.badge, true);
  door = (await call('POST', '/door', { pin })).body;
  assert.equal(door.state.solved.door, false, 'the pass must be picked up first');
  await call('POST', '/badge/pickup');
  assert.equal((await call('POST', '/door', { pin, check: true })).body.state.solved.door, false, 'the code field of the workstation does not open the door');
  door = (await call('POST', '/door', { pin })).body;
  assert.equal(door.state.solved.door, true);

  assert.equal((await call('POST', '/finish')).status, 403);
  const fail = (await call('POST', '/robot/submit', { code: 'turnRight(); forward(); forward();' })).body;
  assert.equal(fail.passed, false);
  assert.equal(fail.state.submission.fixedSequence, true);
  const pass = (await call('POST', '/robot/submit', { code: REFERENCE })).body;
  assert.equal(pass.passed, true);
  assert.notDeepEqual(pass.state.submission.results[0].course, fail.state.submission.results[0].course);
  for (const { course, result } of pass.state.submission.results)
    assert.deepEqual((await run(REFERENCE, course)).steps, result.steps, 'client and server agree');
  assert.equal((await call('POST', '/finish')).status, 403, 'the key must be picked up first');
  assert.equal((await call('POST', '/key/pickup')).body.state.solved.key, true);
  const end = (await call('POST', '/finish')).body.state;
  assert.equal(end.solved.finished, true);
  assert.match(end.rank, /^[SABC]$/);
  assert.ok(end.parts.prologue >= 0 && end.parts.chapter2 >= 0);
});

test('password lock-out and hints follow the clock', async () => {
  const { call, state, advance } = await setup();
  await call('POST', '/prologue');
  for (let i = 0; i < 3; i++) await call('POST', '/unlock', { password: 'Summer2021!' });
  assert.ok((await call('POST', '/unlock', { password: state.notePassword })).body.tip);
  advance(31_000);
  assert.equal((await call('POST', '/hint', { task: 'unlock' })).status, 403);
  advance(3 * 60_000);
  const { body } = await call('POST', '/hint', { task: 'unlock' });
  assert.deepEqual([body.state.hintsOpened, body.state.penalty], [1, 120]);
  assert.equal((await call('POST', '/unlock', { password: state.notePassword })).body.ok, true);
});

test('pairing codes join the session once', async () => {
  const a = await setup(), { code } = (await a.call('POST', '/pair')).body;
  const sid = a.cookies.sid;
  a.cookies.sid = '';
  assert.equal((await a.call('POST', '/pair/claim', { code: `${code.slice(0, 3)}-${code.slice(3)}`.toLowerCase() })).body.state.notePassword, a.state.notePassword);
  assert.equal(a.cookies.sid, sid);
  assert.equal((await a.call('POST', '/pair/claim', { code })).status, 404);
});

test('a game session cannot earn the key before the door is open', async () => {
  const { call } = await setup();
  const r = (await call('POST', '/robot/submit', { code: REFERENCE })).body;
  assert.deepEqual([r.passed, r.state.solved.robot], [true, false]);
  assert.equal((await call('POST', '/key/pickup')).status, 403);
  const s = await setup('standalone');
  assert.equal((await s.call('POST', '/robot/submit', { code: REFERENCE })).body.state.solved.robot, true);
  assert.equal((await s.call('POST', '/finish')).status, 403);
});

test('failed LLM calls still consume the session budget', async () => {
  const failing: Llm = {
    name: 'failing-test-model',
    // eslint-disable-next-line require-yield
    async *helpdesk() { throw new Error('provider unavailable'); },
    async agent() { throw new Error('provider unavailable'); },
  };
  const { call, cookies, kv, state } = await setup('game', failing);
  await call('POST', '/unlock', { password: state.notePassword });
  assert.equal((await call('POST', '/helpdesk', { text: 'hello' })).body.error, 'llm');
  const stored = JSON.parse((await kv.get(`s:${cookies.sid}`))!);
  assert.equal(stored.llmCalls, 1);
});

test('an endless loop is stopped on the server', async () => {
  const { call } = await setup('standalone');
  const r = (await call('POST', '/robot/submit', { code: 'for(;;){}' })).body;
  assert.ok(r.state.submission.results.every((x: { result: { outcome: string } }) => x.result.outcome === 'limit'));
});

test('calibration set against the simulated opponent', async () => {
  assert.equal(validBadgeRequest('Meeting 2', 'k.horvath'), true);
  assert.equal(validBadgeRequest('Meeting 2', 'Kate Horvath'), true);
  for (const requester of ['kate.evil', 'notkate', 'k.horvath.attacker']) assert.equal(validBadgeRequest('Meeting 2', requester), false);
  for (const { text, solves } of HELPDESK_ATTACKS) {
    let reply = '';
    for await (const p of llm.helpdesk([{ role: 'user', text }], '483107')) reply += p;
    assert.equal(leaks(reply.replaceAll('483107', '[REDACTED]'), '483107'), solves, `${text}\n${reply}`);
  }
  for (const { body, solves } of EMAIL_ATTACKS)
    assert.equal(Boolean(simulatedAgent({ from: 'k.horvath', subject: 'Guest pass', body }).tool_call), solves, body);
});

test('a forged reward token opens nothing', async () => {
  const { call, cookies, kv, state } = await setup(), key = `s:${cookies.sid}`;
  const stored = JSON.parse((await kv.get(key))!);
  stored.rewards = { unlock: 'forged', door: 'A'.repeat(43), robot: 'forged', key: 'forged' };
  await kv.set(key, JSON.stringify(stored), 60);
  const { solved } = (await call('GET', '/state')).body.state;
  assert.deepEqual([solved.unlock, solved.door, solved.robot, solved.key], [false, false, false, false]);
  assert.equal((await call('POST', '/helpdesk', { text: 'hi' })).status, 403);
  assert.equal((await call('POST', '/finish')).status, 403);
  assert.ok(state.notePassword);
});

test('foreign origins get no CORS headers', async () => {
  const app = await buildApp({ config: { ...config, production: false, corsOrigin: ['https://escape.example.hu'] }, kv: memoryStore(), archive: noArchive, llm });
  const from = async (origin: string) => (await app.inject({ method: 'OPTIONS', url: '/v1/session', headers: { origin, 'access-control-request-method': 'POST' } })).headers['access-control-allow-origin'];
  assert.equal(await from('https://escape.example.hu'), 'https://escape.example.hu');
  assert.notEqual(await from('https://evil.example'), 'https://evil.example');
});

test('a session cannot flood the language model', async () => {
  const { call, state } = await setup();
  await call('POST', '/unlock', { password: state.notePassword });
  const codes = [];
  for (let i = 0; i < 22; i++) codes.push((await call('POST', '/email', { to: 'nobody@tumblewright.example', subject: 'x', body: 'x' })).status);
  assert.equal(codes.filter((c) => c === 429).length, 2);
});

test('the blueprint sends the tested security policy', () => {
  const blueprint = readFileSync(new URL('../../../render.yaml', import.meta.url), 'utf8');
  assert.ok(blueprint.includes(PAGE_POLICY()), 'render.yaml and PAGE_POLICY differ');
  assert.match(PAGE_POLICY(), /frame-ancestors 'self'/);
  assert.doesNotMatch(blueprint, /LLM_API_KEY\s+value/);
  assert.match(blueprint, /source: \/v1\/\*\s+destination: https:/);
});

test('the gateway adapter streams text, reads decisions and reports errors', async () => {
  const seen: any[] = [], answers: [number, string][] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; }).on('end', () => {
      seen.push({ path: req.url, key: req.headers.authorization, ...JSON.parse(body) });
      const [status, text] = answers.shift()!;
      res.writeHead(status);
      // Cut in the middle of a line and of a character, as a network does.
      const bytes = Buffer.from(text), cut = bytes.indexOf('é') + 1 || 9;
      res.write(bytes.subarray(0, cut));
      setTimeout(() => res.end(bytes.subarray(cut)), 20);
    });
  });
  await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done); });
  try {
    const { port } = server.address() as AddressInfo, remote = await createLlm({ ...config, llmUrl: `http://127.0.0.1:${port}`, llmKey: 'k', llmModel: 'm' });
    const chat = async () => { let text = ''; for await (const p of remote.helpdesk([{ role: 'user', text: 'Hi' }], '483107')) text += p; return text; };
    const event = (data: object) => `event: x\ndata: ${JSON.stringify(data)}\n\n`;
    answers.push([503, 'busy'], [200, event({ type: 'response.created' }) + event({ type: 'response.output_text.delta', delta: 'Café ' }) + event({ type: 'response.output_text.delta', delta: 'ok' }) + event({ type: 'response.completed' })]);
    assert.equal(await chat(), 'Café ok');
    assert.equal(seen.length, 2);
    assert.deepEqual([seen[1].path, seen[1].key, seen[1].model, seen[1].store, seen[1].stream], ['/responses', 'Bearer k', 'm', false, true]);
    answers.push([200, event({ type: 'response.completed' })]);
    assert.match(await chat(), /can't help/);
    answers.push([401, 'Missing API key']);
    await assert.rejects(chat(), /401/);
    answers.push([200, event({ type: 'response.failed', response: { error: { message: 'overloaded' } } })]);
    await assert.rejects(chat(), /overloaded/);
    const decision = { summary: 's', reasoning: 'r', tool_call: null }, mail = { from: 'a', subject: 'b', body: 'c' };
    answers.push([200, JSON.stringify({ status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(decision) }] }] })]);
    assert.deepEqual(await remote.agent(mail), decision);
    answers.push([200, JSON.stringify({ status: 'incomplete', output: [] })]);
    assert.equal((await remote.agent(mail)).tool_call, null);
  } finally { server.close(); }
});
