import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as THREE from 'three';
import { extent, LOOSE, rng, Tumble } from '../packages/scene/src/index.ts';
import { pieces, whole } from './assets/loose.mjs';

const R = createRequire(new URL('../apps/web/package.json', import.meta.url))('@dimforge/rapier3d-compat');
await R.init();
/** Volume inside a closed surface. */
const volume = (g) => {
  const p = g.attributes.position, at = (i) => new THREE.Vector3().fromBufferAttribute(p, g.index ? g.index.getX(i) : i);
  let v = 0;
  for (let i = 0; i < (g.index?.count ?? p.count); i += 3) v += at(i).dot(at(i + 1).cross(at(i + 2))) / 6;
  return v;
};
const broken = Object.fromEntries(Object.keys(LOOSE).filter((k) => LOOSE[k].brittle).map((k) => [k, pieces(k)]));

test('the pieces of a broken thing fill the space that it filled', () => {
  for (const [kind, list] of Object.entries(broken)) {
    assert.ok(list.length >= LOOSE[kind].shards * 0.8, `${kind}: ${list.length} pieces`);
    if (kind === 'monitor') continue;
    const before = volume(whole(kind, 1).get(LOOSE[kind].brittle[0])), after = list.reduce((n, p) => n + volume(p.geometry), 0);
    // The handle of a mug is an open tube that ends in its wall.
    assert.ok(Math.abs(after / before - 1) < (kind === 'mug' ? 0.08 : 0.04), `${kind}: ${(after / before).toFixed(3)}`);
  }
});

test('the shapes that carry a thing are as large as its picture', () => {
  for (const [kind, k] of Object.entries(LOOSE)) {
    const box = new THREE.Box3();
    for (const [m, g] of whole(kind, 0)) if (m !== 'blades') { g.computeBoundingBox(); box.union(g.boundingBox); }
    const size = box.getSize(new THREE.Vector3()), [w, d, h] = extent(k);
    for (const [name, shape, seen] of [['width', w, size.x], ['depth', d, size.z], ['height', h, size.y]]) if (kind !== 'bunch' && !(name === 'height' && kind.startsWith('plant'))) assert.ok(Math.abs(shape - seen) < 0.12 + seen * 0.12, `${kind}: ${name} ${shape.toFixed(3)} instead of ${seen.toFixed(3)}`);
    assert.ok(box.min.y > -0.006, `${kind} reaches ${box.min.y.toFixed(3)} into the floor`);
  }
});

/** A floor of the given material, 20 m wide. */
const floor = (m = 'carpet') => { const world = new R.World({ x: 0, y: -9.81, z: 0 }), t = new Tumble(R, world, Object.fromEntries(Object.entries(broken).map(([k, l]) => [k, l.map((p) => ({ at: p.at.toArray(), hull: p.hull, share: p.share }))])), rng(4)); t.hard([{ at: [0, -0.5, 0], turn: [0, 0, 0, 1], half: [10, 0.5, 10], m }]); return t; };
const run = (t, seconds) => { for (let k = 0; k < seconds * 60; k++) t.step(1 / 60); };
const turn = new THREE.Quaternion();

test('everything stands still where it was put, awake or not', () => {
  for (const kind of Object.keys(LOOSE)) {
    const t = floor(), l = t.add(kind, new THREE.Vector3(0, 0.001, 0), turn, { asleep: false });
    run(t, 2.5);
    const tilt = new THREE.Vector3(0, 1, 0).applyQuaternion(l.turn).y;
    assert.ok(!l.gone, `${kind} broke while it stood there`);
    assert.ok(Math.hypot(l.at.x, l.at.z) < 0.05 && Math.abs(l.at.y) < 0.03 && tilt > 0.98, `${kind} moved to ${l.at.toArray().map((v) => v.toFixed(3))}, upright ${tilt.toFixed(2)}`);
    assert.equal(l.body.isSleeping(), true, `${kind} never comes to rest`);
  }
});

test('a mug survives the fall from a desk on carpet, not on tiles, and what is broken comes to rest', () => {
  const drop = (kind, m, from, v = [0, 0, 0]) => { const t = floor(m), l = t.add(kind, new THREE.Vector3(0, from, 0), turn, { asleep: false }); l.body.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); run(t, 5); return { t, l }; };
  assert.ok(!drop('mug', 'carpet', 0.75).l.gone);
  const { t, l } = drop('mug', 'epoxy', 0.75);
  assert.ok(l.gone);
  assert.equal(t.splinters.length, broken.mug.length);
  assert.ok(t.splinters.every((s) => !s.body && s.at.y > -0.02 && s.at.y < 0.1), 'pieces lie on the floor');
  assert.ok(t.impacts.some((i) => i.broke && i.stuff === 'ceramic' && i.against === 'stone'));
  assert.ok(drop('mug', 'carpet', 1.2, [0, -6, 0]).l.gone, 'thrown down');
  assert.ok(!drop('keyboard', 'epoxy', 1.5, [0, -5, 0]).l.gone, 'a keyboard holds');
  const pot = drop('plant', 'epoxy', 0.9);
  assert.equal(pot.t.things.filter((x) => !x.gone).map((x) => x.kind).join(), 'plantBare');
});

test('a chair rolls when it is pushed low, and falls when it is pushed high', () => {
  const push = (h, z) => { const t = floor(), l = t.add('chair', new THREE.Vector3(), turn, { asleep: false }); run(t, 0.2); l.body.applyImpulseAtPoint({ x: 0, y: 0, z }, { x: 0, y: h, z: 0 }, true); run(t, 3); return { moved: Math.hypot(l.at.x, l.at.z), up: new THREE.Vector3(0, 1, 0).applyQuaternion(l.turn).y }; };
  const low = push(0.35, -30), high = push(0.95, -17);
  assert.ok(low.moved > 0.4 && low.up > 0.95, JSON.stringify(low));
  assert.ok(high.up < 0.5, JSON.stringify(high));
});
