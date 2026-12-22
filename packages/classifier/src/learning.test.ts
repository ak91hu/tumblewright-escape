import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hash, heat, judge, pixels, random, train, truth, type Parcel, type Photo } from './index.ts';

const parcels: Parcel[] = (['glass', 'weight'] as const).flatMap((mark) => (['red', 'blue'] as const).flatMap((tape) => (['brown', 'white'] as const).flatMap((card) => (['dark', 'light'] as const).flatMap((mat) => (['left', 'right'] as const).map((spot) => ({ id: `${mark}.${tape}.${card}.${mat}.${spot}`, mark, tape, card, mat, spot, seed: hash(mark + tape + card + mat + spot) }))))));
const photos: Photo[] = parcels.map((p) => ({ ...p, tag: truth(p) }));

test('the order of the photos does not matter', () => {
  const a = train(photos), b = train([...photos].reverse());
  for (const p of parcels) { const x = judge(a, p), y = judge(b, p); assert.equal(x.said, y.said, p.id); assert.ok(Math.abs(x.sure - y.sure) < 1e-9); }
});

test('the machine learns what it is told, not what is true', () => {
  const lied = train(photos.map((p) => ({ ...p, tag: p.tag === 'fragile' ? 'sturdy' : 'fragile' })));
  for (const p of parcels) { const v = judge(lied, p); assert.equal(v.right, false, p.id); assert.notEqual(v.said, truth(p)); }
});

test('training leaves the photos as they are', () => {
  const before = JSON.stringify(photos);
  train(photos);
  assert.equal(JSON.stringify(photos), before);
});

test('certainty and heat stay between 0 and 1', () => {
  for (const set of [photos, photos.slice(0, 5), []]) {
    const m = train(set);
    for (const p of parcels) {
      const { sure } = judge(m, p), map = heat(m, p);
      assert.ok(sure >= 0 && sure <= 1);
      assert.ok(map.length === 96 && map.every((v) => v >= 0 && v <= 1), p.id);
    }
  }
});

test('the picture of a parcel holds real colours, and its seed changes only details', () => {
  const [p] = parcels, a = pixels(p), b = pixels({ ...p, seed: 5 });
  assert.ok(a.every((v) => v > -0.1 && v < 1.2));
  // The address differs, everything else only by brightness and grain.
  assert.ok(a.filter((v, i) => Math.abs(v - b[i]) > 0.25).length <= 7 * 3 * 3);
});

test('seeds give even numbers that can be repeated', () => {
  const list = (seed: number) => { const r = random(seed); return Array.from({ length: 2000 }, r); };
  assert.deepEqual(list(3), list(3));
  const all = list(9), mean = all.reduce((x, y) => x + y) / all.length;
  assert.ok(Math.abs(mean - 0.5) < 0.03 && all.every((v) => v >= 0 && v < 1));
  assert.notEqual(hash('a'), hash('b'));
});
