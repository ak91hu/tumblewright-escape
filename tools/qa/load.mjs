// Plays the whole server side of the game with many players at once and checks how long they wait. All of them share one
// address, like a class behind one router. Starts the e2e build of the API (rule-based opponent) unless --url names a server.
// Usage: node tools/qa/load.mjs [--players=20] [--limit=2500] [--url=http://localhost:8787] [--wrap="command that starts the server"]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { HELPDESK_ATTACKS, EMAIL_ATTACKS } from '../../apps/api/src/attacks.ts';
import { REFERENCE } from '../../packages/robot-sim/src/index.ts';

const arg = (name, fallback) => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : fallback; };
const players = Number(arg('players', 20)), limit = Number(arg('limit', 2500)), port = 8796, base = arg('url', `http://localhost:${port}`), wrap = arg('wrap', '').split(' ').filter(Boolean);
let server;
if (!arg('url')) {
  const [command, ...rest] = [...wrap, process.execPath, fileURLToPath(new URL('../../apps/api/dist/server.js', import.meta.url))];
  server = spawn(command, rest, { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'ignore', 'inherit'] });
  process.on('exit', () => server.kill());
  for (const end = Date.now() + 60000; ;) { if (server.exitCode !== null || Date.now() > end) throw new Error('The server did not start'); try { if ((await fetch(`${base}/health`)).ok) break; } catch { await new Promise((r) => setTimeout(r, 50)); } }
}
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
  assert.equal((await call('/robot/submit', { code: 'while (true) { turnLeft(); }' })).passed, false);
  assert.equal((await call('/robot/submit', { code: REFERENCE })).passed, true);
  await call('/key/pickup');
  assert.equal((await call('/finish')).state.solved.finished, true);
}
const t = performance.now();
await Promise.all(Array.from({ length: players }, (_, k) => play(k)));
console.log(`${players} players finished together in ${((performance.now() - t) / 1000).toFixed(1)} s`);
let slow = false;
for (const [path, list] of times) {
  list.sort((a, b) => a - b);
  const p95 = list[Math.ceil(list.length * 0.95) - 1], judged = path === '/robot/submit', max = judged ? limit * 8 : limit;
  slow ||= p95 > max;
  console.log(`${p95 > max ? 'SLOW' : 'ok  '} ${path.padEnd(16)} median ${list[list.length >> 1].toFixed(0).padStart(6)} ms, 95% ${p95.toFixed(0).padStart(6)} ms of ${max}`);
}
process.exit(slow ? 1 : 0);
