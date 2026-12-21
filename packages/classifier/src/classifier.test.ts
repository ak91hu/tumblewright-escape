import { test } from 'node:test';
import assert from 'node:assert/strict';
import { H, heat, judge, pixels, STICKERS, TILE, train, truth, W, type Parcel, type Photo } from './index.ts';

let n = 0;
const parcel = (p: Partial<Parcel>): Parcel => ({ id: `p${++n}`, mark: 'glass', tape: 'red', card: 'brown', mat: 'dark', spot: 'left', seed: n * 7919, ...p });
const photo = (p: Partial<Parcel>): Photo => { const q = parcel(p); return { ...q, tag: truth(q) }; };
const MARKS = ['glass', 'weight'] as const, SPOTS = ['left', 'right'] as const, TAPES = ['red', 'blue'] as const;

test('the same parcel always gives the same picture, and another seed another one', () => {
  const p = parcel({});
  assert.deepEqual(pixels(p), pixels({ ...p }));
  assert.notDeepEqual(pixels(p), pixels({ ...p, seed: 1 }));
  assert.equal(pixels(p).length, W * H * 3);
});

test('pairs that differ only in the sign teach the sign', () => {
  const m = train(SPOTS.flatMap((spot) => TAPES.flatMap((tape) => MARKS.map((mark) => photo({ mark, spot, tape, mat: tape === 'red' ? 'dark' : 'light' })))));
  for (const mark of MARKS) for (const spot of SPOTS) for (const tape of TAPES) for (const mat of ['dark', 'light'] as const) for (const card of ['brown', 'white'] as const) assert.ok(judge(m, parcel({ mark, spot, tape, mat, card })).right);
  const p = parcel({ spot: 'right' }), map = heat(m, p), best = map.indexOf(Math.max(...map)), [x, y, w, h] = STICKERS.right, bx = (best % (W / TILE)) * TILE, by = Math.floor(best / (W / TILE)) * TILE;
  assert.ok(bx + TILE > x && bx < x + w && by + TILE > y && by < y + h, 'the model looks at the sticker');
});

test('a habit of the photos is learned instead of the sign', () => {
  const m = train(Array.from({ length: 12 }, (_, i) => photo({ mark: MARKS[i % 2], tape: TAPES[i % 2], spot: SPOTS[i % 4 < 2 ? 0 : 1] })));
  assert.equal(judge(m, parcel({ mark: 'weight', tape: 'red' })).said, 'fragile');
  assert.equal(judge(m, parcel({ mark: 'glass', tape: 'blue' })).said, 'sturdy');
});

test('an empty or one-sided set does not break anything', () => {
  for (const set of [[], [photo({})], [photo({}), photo({})]]) { const m = train(set), v = judge(m, parcel({})); assert.ok(Number.isFinite(v.sure) && heat(m, parcel({})).every(Number.isFinite)); }
});
