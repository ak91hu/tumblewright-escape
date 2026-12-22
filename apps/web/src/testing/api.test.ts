import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, get, post, stream } from '../api';

const bytes = (text: string) => new TextEncoder().encode(text);
/** Lets the next request end with these pieces. */
const answer = (pieces: Uint8Array[], status = 200) => { globalThis.fetch = async () => new Response(new ReadableStream({ start(c) { for (const p of pieces) c.enqueue(p); c.close(); } }), { status }); };
const event = (name: string, data: object) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
const code = (expected: string) => (e: unknown) => e instanceof ApiError && e.code === expected;

test('a stream is read the same way however the network cuts it', async () => {
  const whole = bytes(event('delta', { text: 'Café – ' }) + event('delta', { text: 'a\n\nb' }) + event('done', { state: { now: 7 } }));
  for (const size of [1, 2, 3, 7, 50, whole.length]) {
    const got: string[] = [];
    answer(Array.from({ length: Math.ceil(whole.length / size) }, (_, i) => whole.slice(i * size, (i + 1) * size)));
    const state = await stream('/x', {}, (name, data: { text: string }) => { got.push(`${name}:${data.text}`); });
    assert.deepEqual([got, state], [['delta:Café – ', 'delta:a\n\nb'], { now: 7 }], `pieces of ${size}`);
  }
});

test('a stream that fails or breaks off is an error, never a silent end', async () => {
  answer([bytes(event('delta', { text: 'x' }) + event('failed', { error: 'budget', message: 'Used up.' }))]);
  await assert.rejects(stream('/x', {}, () => {}), code('budget'));
  answer([bytes(event('delta', { text: 'x' }))]);
  await assert.rejects(stream('/x', {}, () => {}), code('offline'));
  answer([]);
  await assert.rejects(stream('/x', {}, () => {}), code('offline'));
});

test('errors carry the word of the server, and a broken answer still gives one', async () => {
  answer([bytes('{"error":"locked","message":"Room 3 is still locked."}')], 403);
  await assert.rejects(get('/x'), (e: Error) => code('locked')(e) && e.message.startsWith('Room 3'));
  answer([bytes('<html>Bad gateway</html>')], 502);
  await assert.rejects(post('/x'), code('error'));
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(get('/x'), code('offline'));
});
