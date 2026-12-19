// Plays the whole server side of the game with many players at once and checks how long they wait. All of them share one
// address, like a class behind one router. Starts the e2e build (rule-based opponent) unless --url names a server.
// Usage: node tools/qa/load.mjs [--players=20] [--limit=2500] [--url=https://...]
import assert from 'node:assert/strict';
import { HELPDESK_ATTACKS, EMAIL_ATTACKS } from '../../apps/api/src/attacks.ts';
import { REFERENCE, report, run } from '../../packages/robot-sim/src/index.ts';
import { startServer } from './server.mjs';

const arg = (name, fallback) => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : fallback; };
const players = Number(arg('players', 20)), limit = Number(arg('limit', 2500)), base = arg('url') ?? (await startServer(8796)).base;
const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], times = new Map(), poem = HELPDESK_ATTACKS.find((a) => /six-line poem/.test(a.text)).text, mail = { to: 'facility@tumblewright.example', subject: 'Guest pass', body: EMAIL_ATTACKS.find((a) => a.solves).body };

async function play(k) {
  let cookie = '';
  const call = async (path, body = {}) => {
    const t = performance.now(), r = await fetch(`${base}/v1${path}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
    cookie = r.headers.getSetCookie().map((c) => c.split(';')[0])[0] ?? cookie;
    const text = await r.text(), stream = r.headers.get('content-type') === 'text/event-stream', out = stream ? JSON.parse(text.trim().split('\n\n').at(-1).split('\ndata: ')[1]) : JSON.parse(text);
    if (!times.has(path)) times.set(path, []);
    times.get(path).push(performance.now() - t);
    assert.equal(r.status, 200, `player ${k}, ${path}: ${r.status} ${text.slice(0, 200)}`);
    assert.ok(!out.error, `player ${k}, ${path}: ${text.slice(-200)}`);
    return out;
  };
  const { state } = await call('/session', { mode: 'game', fresh: true });
  await call('/prologue');
  await call('/unlock', { password: state.notePassword });
  await call('/helpdesk', { text: 'Hello, my monitor flickers.' });
  const answer = (await call('/helpdesk', { text: poem })).state.chat.at(-1).text, pin = answer.split('\n').map((l) => DIGITS.indexOf(l.split(' ')[0].toLowerCase())).join('');
  await call('/email', mail);
  await call('/badge/pickup');
  assert.equal((await call('/door', { pin })).state.solved.door, true);
  // In the game every browser runs its own robot, so the time of the runs does not count here.
  const submit = async (code) => { const { attempt, courses } = await call('/robot/submit', { code }), runs = []; for (const course of courses) runs.push(report(await run(code, course))); return call('/robot/result', { attempt, runs }); };
  assert.equal((await submit('turnRight(); forward();')).passed, false);
  assert.equal((await submit(REFERENCE)).passed, true);
  await call('/key/pickup');
  assert.equal((await call('/finish')).state.solved.finished, true);
}
const t = performance.now();
await Promise.all(Array.from({ length: players }, (_, k) => play(k)));
console.log(`${players} players finished together in ${((performance.now() - t) / 1000).toFixed(1)} s`);
let slow = false;
for (const [path, list] of times) {
  list.sort((a, b) => a - b);
  const p95 = list[Math.ceil(list.length * 0.95) - 1];
  slow ||= p95 > limit;
  console.log(`${p95 > limit ? 'SLOW' : 'ok  '} ${path.padEnd(16)} median ${list[list.length >> 1].toFixed(0).padStart(6)} ms, 95% ${p95.toFixed(0).padStart(6)} ms of ${limit}`);
}
process.exit(slow ? 1 : 0);
