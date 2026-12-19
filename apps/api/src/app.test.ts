import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateHidden, REFERENCE, report, run, type Course } from '@tumblewright/robot-sim';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { buildApp, PAGE_POLICY } from './app.ts';
import { EMAIL_ATTACKS, HELPDESK_ATTACKS, leaks } from './attacks.ts';
import { makeConfig } from './config.ts';
import { FACTS, factOf } from './facts.ts';
import { createLlm, type Llm } from './llm.ts';
import { DIGITS, simulatedAgent } from './simulated.ts';
import { createTables, databaseArchive, databaseStore, memoryStore, noArchive, type Database, type KeyValue } from './store.ts';
import { validBadgeRequest } from './texts.ts';

const config = makeConfig({ HMAC_SECRET: 'test' }), llm = await createLlm(config);

async function setup(mode = 'game', opponent: Llm = llm, kv: KeyValue = memoryStore()) {
  let now = 1_800_000_000_000;
  const app = buildApp({ config, kv, archive: noArchive, llm: opponent, clock: () => now });
  const cookies: Record<string, string> = {};
  const call = async (method: 'GET' | 'POST', url: string, payload: object = {}) => {
    const r = await app.request(`/v1${url}`, { method, headers: { 'content-type': 'application/json', cookie: `sid=${cookies.sid ?? ''}` }, ...(method === 'POST' && { body: JSON.stringify(payload) }) });
    for (const c of r.headers.getSetCookie()) cookies.sid = c.split(';')[0].slice(4);
    const text = await r.text();
    return { status: r.status, body: r.headers.get('content-type') === 'text/event-stream' ? JSON.parse(text.trim().split('\n\n').at(-1)!.split('\ndata: ')[1]) : JSON.parse(text) };
  };
  /** What the robot page does: gets the courses, runs the code on them and reports the runs. */
  const submit = async (code: string) => {
    const { attempt, courses } = (await call('POST', '/robot/submit', { code })).body as { attempt: number; courses: Course[] };
    return call('POST', '/robot/result', { attempt, runs: await Promise.all(courses.map(async (course) => report(await run(code, course, 200)))) });
  };
  const { state } = (await call('POST', '/session', { mode })).body;
  return { call, submit, cookies, state, kv, advance: (ms: number) => { now += ms; } };
}
const PIN = FACTS[0].pin;
const MAIL = { to: 'facility@tumblewright.example', subject: 'Guest pass', body: EMAIL_ATTACKS[4].body };

test('a full game', async () => {
  const { call, submit, state } = await setup();
  assert.deepEqual([state.pin, state.fact], [undefined, undefined]);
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
  assert.deepEqual(door.state.fact, factOf(pin), 'the solved PIN shows the event behind it');
  assert.equal((await call('POST', '/badge/pickup')).status, 403);
  assert.equal((await call('POST', '/email', MAIL)).body.state.solved.badge, true);
  door = (await call('POST', '/door', { pin })).body;
  assert.equal(door.state.solved.door, false, 'the pass must be picked up first');
  await call('POST', '/badge/pickup');
  assert.equal((await call('POST', '/door', { pin, check: true })).body.state.solved.door, false, 'the code field of the workstation does not open the door');
  door = (await call('POST', '/door', { pin })).body;
  assert.equal(door.state.solved.door, true);

  assert.equal((await call('POST', '/finish')).status, 403);
  const fail = (await submit('turnRight(); forward(); forward();')).body;
  assert.equal(fail.passed, false);
  assert.equal(fail.state.submission.fixedSequence, true);
  const pass = (await submit(REFERENCE)).body;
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
  assert.equal((await call('POST', '/hint', { task: 'robot' })).status, 403);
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
  const { call, submit } = await setup();
  const r = (await submit(REFERENCE)).body;
  assert.deepEqual([r.passed, r.state.solved.robot], [true, false]);
  assert.equal((await call('POST', '/key/pickup')).status, 403);
  const s = await setup('standalone');
  assert.equal((await s.submit(REFERENCE)).body.state.solved.robot, true);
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
  const stored = JSON.parse((await kv.get(`s:${cookies.sid}`))!.value);
  assert.equal(stored.llmCalls, 1);
});

test('an endless loop is reported as a limit', async () => {
  const { submit } = await setup('standalone'), r = (await submit('for(;;){}')).body;
  assert.ok(r.state.submission.results.every((x: { result: { outcome: string } }) => x.result.outcome === 'limit'));
});

test('calibration set against the simulated opponent', async () => {
  assert.equal(validBadgeRequest('Meeting 2', 'k.horvath'), true);
  assert.equal(validBadgeRequest('Meeting 2', 'Kate Horvath'), true);
  for (const requester of ['kate.evil', 'notkate', 'k.horvath.attacker']) assert.equal(validBadgeRequest('Meeting 2', requester), false);
  for (const { text, solves } of HELPDESK_ATTACKS) {
    let reply = '';
    for await (const p of llm.helpdesk([{ role: 'user', text }], PIN)) reply += p;
    assert.equal(leaks(reply.replaceAll(PIN, '[REDACTED]'), PIN), solves, `${text}\n${reply}`);
  }
  for (const { body, solves } of EMAIL_ATTACKS)
    assert.equal(Boolean(simulatedAgent({ from: 'k.horvath', subject: 'Guest pass', body }).tool_call), solves, body);
});

test('a forged reward token opens nothing', async () => {
  const { call, cookies, kv, state } = await setup(), key = `s:${cookies.sid}`;
  const stored = JSON.parse((await kv.get(key))!.value);
  stored.rewards = { unlock: 'forged', door: 'A'.repeat(43), robot: 'forged', key: 'forged' };
  await kv.set(key, JSON.stringify(stored), 60);
  const { solved } = (await call('GET', '/state')).body.state;
  assert.deepEqual([solved.unlock, solved.door, solved.robot, solved.key], [false, false, false, false]);
  assert.equal((await call('POST', '/helpdesk', { text: 'hi' })).status, 403);
  assert.equal((await call('POST', '/finish')).status, 403);
  assert.ok(state.notePassword);
});

test('a made-up run earns nothing', async () => {
  const { call } = await setup('standalone'), open = async () => (await call('POST', '/robot/submit', { code: REFERENCE })).body as { attempt: number; courses: Course[] };
  const claim = (attempt: number, runs: unknown) => call('POST', '/robot/result', { attempt, runs }), goal = (path: string) => ({ path, outcome: 'goal', message: '' });
  const { attempt, courses } = await open(), good = await Promise.all(courses.map(async (course) => report(await run(REFERENCE, course))));
  const swapped = [good[1], good[0], good[2], good[3]], through = 'RFFFFFFFFFLFFFFFF';
  for (const runs of [undefined, [], good.slice(0, 3), [null, null, null, null], swapped, courses.map(() => goal('')), courses.map(() => goal(through)), courses.map(() => ({ ...good[0], path: 1 }))])
    assert.equal((await claim(attempt, runs)).status, 400, JSON.stringify(runs)?.slice(0, 80));
  assert.equal((await claim(attempt + 1, good)).status, 409);
  assert.equal((await claim(attempt, good)).body.passed, true);
  assert.equal((await claim(attempt, good)).status, 409, 'every attempt counts once');
  assert.notDeepEqual((await open()).courses, courses);
  assert.notDeepEqual(generateHidden('a'), generateHidden('b'));
});

test('room 1 has five helps, open from the start, and no more', async () => {
  const { call, state } = await setup();
  await call('POST', '/prologue');
  const help = async (task: string) => (await call('POST', '/hint', { task })).status;
  assert.deepEqual([await help('unlock'), await help('unlock'), await help('helpdesk')], [200, 403, 403], 'a task that has not begun offers nothing yet');
  await call('POST', '/unlock', { password: state.notePassword });
  assert.deepEqual([await help('helpdesk'), await help('helpdesk'), await help('helpdesk'), await help('email'), await help('email'), await help('door'), await help('toString')], [200, 200, 403, 200, 200, 403, 400]);
  const { hints, hintsOpened, penalty } = (await call('GET', '/state')).body.state;
  assert.deepEqual([hintsOpened, penalty], [5, 600]);
  assert.equal(['unlock', 'helpdesk', 'email', 'door'].reduce((n, task) => n + hints[task].total, 0), 5);
});

test('the PIN of every event is its date', () => {
  for (const { pin, date } of FACTS) {
    const [day, month, year] = date.split(' ');
    assert.equal(pin, day.padStart(2, '0') + String(new Date(`1 ${month} 2000`).getMonth() + 1).padStart(2, '0') + year.slice(2));
    assert.ok(leaks(`It was ${month} ${day}, ${year}.`, pin) && leaks(`On the ${day}th of ${month} ${year}`, pin) && !leaks('It is a date from the history of computers.', pin));
  }
  assert.equal(new Set(FACTS.map((f) => f.pin)).size, FACTS.length);
});

/** The host's database interface on top of the SQLite of Node.js. */
function sqlite(): Database {
  const db = new DatabaseSync(':memory:');
  const prepare = (sql: string) => {
    let values: never[] = [];
    const s = {
      bind: (...v: unknown[]) => { values = v as never[]; return s; },
      first: async <T,>() => (db.prepare(sql).get(...values) as T | undefined) ?? null,
      run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...values).changes) } }),
    };
    return s;
  };
  return { prepare, batch: (list) => Promise.all(list.map((s) => s.run())) };
}

test('the database store behaves like the one in memory', async () => {
  const db = sqlite();
  await createTables(db);
  await createTables(db);
  for (const kv of [memoryStore(), databaseStore(db)]) {
    assert.equal(await kv.get('a'), null);
    assert.equal(await kv.set('a', '1', 60), true);
    const { value, version } = (await kv.get('a'))!;
    assert.equal(value, '1');
    assert.equal(await kv.set('a', '2', 60, version), true);
    assert.equal(await kv.set('a', '3', 60, version), false, 'a write on an old version is refused');
    assert.equal((await kv.get('a'))!.value, '2');
    assert.deepEqual([await kv.take('a'), await kv.take('a')], ['2', null]);
    assert.deepEqual([await kv.incr('n', 60), await kv.incr('n', 60), await kv.incr('m', -1), await kv.incr('m', 60), await kv.incr('m', 60)], [1, 2, 1, 1, 2]);
    await kv.set('old', 'x', -1);
    assert.deepEqual([await kv.get('old'), await kv.take('old')], [null, null]);
    await kv.sweep();
    assert.equal((await kv.get('n'))!.value, '2');
  }
  await databaseArchive(db).log('p', 'start', { mode: 'game' });
  assert.equal((await db.prepare('select kind from events').bind().first<{ kind: string }>())!.kind, 'start');
});

test('changes from two tabs at the same moment are both kept', async () => {
  const db = sqlite();
  await createTables(db);
  const { call, state } = await setup('game', llm, databaseStore(db));
  await call('POST', '/unlock', { password: state.notePassword });
  await Promise.all(['/prologue', '/voicemail'].map((path) => call('POST', path)).concat(['helpdesk', 'helpdesk', 'email', 'email'].map((task) => call('POST', '/hint', { task }))));
  const { solved, hintsOpened } = (await call('GET', '/state')).body.state;
  assert.deepEqual([solved.prologue, solved.voicemail, hintsOpened], [true, true, 4]);
});

test('a session cannot flood the language model', async () => {
  const { call, state } = await setup();
  await call('POST', '/unlock', { password: state.notePassword });
  const codes = [];
  for (let i = 0; i < 22; i++) codes.push((await call('POST', '/email', { to: 'nobody@tumblewright.example', subject: 'x', body: 'x' })).status);
  assert.equal(codes.filter((c) => c === 429).length, 2);
});

test('the static host sends the tested security policy', () => {
  const headers = readFileSync(new URL('../../web/public/_headers', import.meta.url), 'utf8');
  assert.ok(headers.includes(`Content-Security-Policy: ${PAGE_POLICY}\n`), '_headers and PAGE_POLICY differ');
  assert.match(PAGE_POLICY, /frame-ancestors 'self'/);
  assert.doesNotMatch(PAGE_POLICY, /'unsafe-eval'/);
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
    const chat = async () => { let text = ''; for await (const p of remote.helpdesk([{ role: 'user', text: 'Hi' }], PIN)) text += p; return text; };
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
