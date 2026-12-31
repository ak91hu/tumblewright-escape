import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { FACTS } from '@tumblewright/vault/facts';
import { PAGE_POLICY } from './app.ts';
import { config, llm, setup, sqlite } from './harness.ts';
import { createLlm, type Llm } from './llm.ts';
import { createTables, databaseArchive, databaseStore, memoryStore, type KeyValue } from './store.ts';

// The tests that play the rooms give away how they are solved; they are in the vault.
const PIN = FACTS[0].pin;
const passwordOf = async (kv: KeyValue, sid: string) => JSON.parse((await kv.get(`s:${sid}`))!.value).password as string;

test('the rooms open one after the other, on every page', async () => {
  for (const mode of ['game', 'standalone']) {
    const { call } = await setup(mode);
    for (const [path, body] of [['/helpdesk', { text: 'hi' }], ['/email', { to: 'a', subject: 'b', body: 'c' }], ['/robot/submit', { code: 'forward();' }], ['/continue', {}], ['/sorting/start', {}], ['/sorting/exam', { photos: [] }], ['/briefing/start', {}], ['/dispatch/start', {}], ['/dispatch/try', { card: 'a1' }], ['/dispatch/run', { lanes: {} }], ['/studio/start', {}], ['/canteen/start', {}], ['/canteen/swap', {}], ['/key/pickup', {}], ['/finish', {}]] as const)
      assert.equal((await call('POST', path, body)).status, 403, `${mode} ${path}`);
    for (const path of ['/sorting/photos', '/briefing/pile', '/dispatch/cards']) assert.equal((await call('GET', path)).status, 403);
    for (const path of ['/briefing/ask', '/briefing/file', '/studio/print', '/canteen/say']) assert.equal((await call('POST', path, { text: 'hi' })).status, 403, path);
  }
});

test('pairing codes join the session once', async () => {
  const a = await setup(), { code } = (await a.call('POST', '/pair')).body;
  const sid = a.cookies.sid;
  a.cookies.sid = '';
  assert.equal((await a.call('POST', '/pair/claim', { code: `${code.slice(0, 3)}-${code.slice(3)}`.toLowerCase() })).body.state.note, a.state.note);
  assert.equal(a.cookies.sid, sid);
  assert.equal((await a.call('POST', '/pair/claim', { code })).status, 404);
});

test('failed LLM calls still consume the session budget', async () => {
  const failing: Llm = {
    name: 'failing-test-model',
    // eslint-disable-next-line require-yield
    async *helpdesk() { throw new Error('provider unavailable'); },
    // eslint-disable-next-line require-yield
    async *helper() { throw new Error('provider unavailable'); },
    async agent() { throw new Error('provider unavailable'); },
    async briefing() { throw new Error('provider unavailable'); },
    async report() { throw new Error('provider unavailable'); },
    async printer() { throw new Error('provider unavailable'); },
    async guess() { throw new Error('provider unavailable'); },
  };
  const { call, cookies, kv } = await setup('game', failing);
  await call('POST', '/unlock', { password: await passwordOf(kv, cookies.sid) });
  assert.equal((await call('POST', '/helpdesk', { text: 'hello' })).body.error, 'llm');
  const stored = JSON.parse((await kv.get(`s:${cookies.sid}`))!.value);
  assert.equal(stored.llmCalls, 1);
});

test('a forged reward token opens nothing', async () => {
  const { call, cookies, kv } = await setup(), key = `s:${cookies.sid}`;
  const stored = JSON.parse((await kv.get(key))!.value);
  stored.rewards = { unlock: 'forged', door: 'A'.repeat(43), robot: 'forged', sorting: 'forged', key: 'forged' };
  await kv.set(key, JSON.stringify(stored), 60);
  const { solved } = (await call('GET', '/state')).body.state;
  assert.deepEqual([solved.unlock, solved.door, solved.robot, solved.sorting, solved.key], [false, false, false, false, false]);
  assert.equal((await call('POST', '/helpdesk', { text: 'hi' })).status, 403);
  assert.equal((await call('POST', '/finish')).status, 403);
});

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

test('the time that was really played is added up for every game', async () => {
  const db = sqlite();
  await createTables(db);
  const { call, cookies, kv, advance } = await setup('game', llm, databaseStore(db), 'en', databaseArchive(db)), time = async (seconds: unknown) => (await call('POST', '/time', { seconds })).status;
  const row = () => db.prepare('select seconds, room from playtime').bind().first<object>();
  advance(60_000);
  assert.equal(await time(60), 200);
  assert.deepEqual({ ...await row() }, { seconds: 60, room: 0 });
  await call('POST', '/prologue');
  advance(30_000);
  await time(80_000);
  assert.deepEqual({ ...await row() }, { seconds: 95, room: 1 }, 'nobody plays longer than time passes');
  for (const wrong of [0, -5, 1.5, '60', 1e9, undefined]) assert.equal(await time(wrong), 400);
  const { sid } = cookies;
  cookies.sid = 'unknown';
  assert.equal(await time(60), 401);
  const s = JSON.parse((await kv.get(`s:${sid}`))!.value), archive = databaseArchive(db);
  await archive.play('b', s.createdAt, s.createdAt + 9e6, 6000, 8);
  await archive.play('c', s.createdAt, s.createdAt + 9e6, 1200, 3);
  // The log takes the clock of the computer, the games that of the test.
  await db.prepare('update events set at = ?1').bind(s.createdAt).run();
  assert.deepEqual({ ...await db.prepare('select visits, played, average, median, longest, finished from playtime_days').bind().first<object>() }, { visits: 1, played: 3, average: 40.5, median: 20, longest: 100, finished: 1 });
  assert.deepEqual({ ...await db.prepare("select * from playtime_rooms where reached = 'Finished'").bind().first<object>() }, { reached: 'Finished', games: 1, average: 100 });
});

test('changes from two tabs at the same moment are both kept', async () => {
  const db = sqlite();
  await createTables(db);
  const kv = databaseStore(db), { call, cookies } = await setup('game', llm, kv);
  await call('POST', '/unlock', { password: await passwordOf(kv, cookies.sid) });
  await Promise.all(['/prologue', '/voicemail'].map((path) => call('POST', path)).concat(['helpdesk', 'helpdesk', 'email', 'email'].map((task) => call('POST', '/hint', { task }))));
  const { solved, hintsOpened } = (await call('GET', '/state')).body.state;
  assert.deepEqual([solved.prologue, solved.voicemail, hintsOpened], [true, true, 4]);
});

test('a session cannot flood the language model', async () => {
  const { call, cookies, kv } = await setup();
  await call('POST', '/unlock', { password: await passwordOf(kv, cookies.sid) });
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
