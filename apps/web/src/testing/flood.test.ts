import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Builder, BURST, buildDebris, buildOffice, buildStairs, burstTime, CARGO, DEBRIS, FIRE_DOOR, FLOATS, floodLevel, OFFICE, WATER_LEVEL, WELL, type Float } from '@tumblewright/scene';
import { Surge } from '../engine/water';
import { Player } from '../game/player';

const FRAME = 1 / 60, kinds = Object.keys(FLOATS) as Float[];
/** A flood that carries every thing straight into the room and leaves it 1 m from the next. */
const tracks = CARGO.map((_, i) => Array.from({ length: (BURST.columns * BURST.rows) / 2 }, (_, k): [number, number, number, number] => { const s = k / (BURST.columns * BURST.rows / 2 - 1); return [-3.5 + (i % 8), FIRE_DOOR.y + 0.5 + s * (1 + Math.floor(i / 8)), 0.5 * (1 - s), i]; }));
const surge = () => new Surge(new THREE.Texture(), tracks as never);
/** Where the parts of all things are, as one box and as one list of numbers. */
const shape = (s: Surge) => s.cargo.children.flatMap((m) => [...((m as THREE.Mesh).geometry.attributes.position.array as Float32Array)]);

before(() => Player.ready());

test('the water in the stairwell only falls, and stands still at both ends', () => {
  assert.equal(floodLevel(0), WATER_LEVEL.high);
  assert.ok(Math.abs(floodLevel(20) - WATER_LEVEL.low) < 1e-9);
  for (let t = 0; t < 20; t += 0.1) { const fall = floodLevel(t) - floodLevel(t + 0.1); assert.ok(fall >= 0 && fall < 0.05, `falls ${fall} m at ${t.toFixed(1)} s`); }
});

test('the pictures of the flood follow each other without a gap and end with it', () => {
  const last = BURST.columns * BURST.rows - 1;
  assert.equal(burstTime(0), 0);
  assert.ok(Math.abs(burstTime(last) - BURST.seconds) < 1e-9);
  for (let f = 0; f < last; f++) assert.ok(burstTime(f + 1) - burstTime(f) > 0 && burstTime(f + 1) - burstTime(f) < 0.2, `frame ${f}`);
});

test('whatever floats has a body with detail, lies on the ground and is as large as the water believes', () => {
  assert.ok(new Set([...DEBRIS.map(([k]) => k), ...CARGO]).size === kinds.length, 'every kind is used');
  for (const kind of kinds) {
    const b = new Builder(1), box = new THREE.Box3(), { radius, draft, h } = FLOATS[kind];
    buildDebris(b, kind);
    let corners = 0;
    for (const g of [...b.parts.values()].flat()) { g.computeBoundingBox(); box.union(g.boundingBox!); corners += g.attributes.position.count; }
    assert.ok(Math.abs(box.min.y) < 0.012, `${kind} starts at ${box.min.y}`);
    assert.ok(box.max.y < h * 1.6 + 0.02 && draft < h + 0.001, `${kind} is ${box.max.y} m high`);
    assert.ok(Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z) < radius * 1.7 + 0.02, `${kind} reaches beyond its radius`);
    assert.ok(corners > 60 || ['paper', 'page', 'shard'].includes(kind), `${kind} is only a block`);
  }
});

test('the flood carries its things into the office and leaves them there', () => {
  const s = surge();
  s.update(4, 0.5);
  const afloat = shape(s);
  assert.ok(s.mesh.visible && s.spray.visible);
  s.update(99);
  const lying = shape(s);
  assert.ok(!s.mesh.visible && !s.spray.visible && !s.mist.visible, 'the water has gone');
  assert.ok(s.cargo.visible && lying.some((v, i) => Math.abs(v - afloat[i]) > 0.1), 'the things have moved on and are still there');
  for (const m of s.cargo.children as THREE.Mesh[]) { m.geometry.computeBoundingBox(); assert.ok(m.geometry.boundingBox!.min.y > -0.012 && m.geometry.boundingBox!.max.y < 0.8, `${m.name} neither sinks into the floor nor floats over it`); }
  s.update(120);
  assert.deepEqual(shape(s), lying, 'nothing moves by itself any more');
});

test('feet push the things aside, but never through a wall, and a new game puts them back', () => {
  const s = surge(), [x, y] = tracks[0].at(-1)!;
  s.update(5, 0.4);
  assert.equal(s.nudge(x, y), undefined, 'not while the water runs');
  s.update(99);
  const lying = shape(s);
  assert.equal(s.nudge(6.9, 8), undefined, 'nothing lies in the far corner');
  assert.ok(s.nudge(x + 0.05, y));
  assert.notDeepEqual(shape(s), lying);
  for (let i = 0; i < 200; i++) s.nudge(x + 0.05 - i * 0.05, y);
  for (const m of s.cargo.children as THREE.Mesh[]) { m.geometry.computeBoundingBox(); assert.ok(m.geometry.boundingBox!.min.x > OFFICE.x0 - 0.05, `${m.name} is in the wall`); }
  s.update(0);
  s.update(99);
  assert.deepEqual(shape(s), lying);
});

test('nobody gets his head out of the stairwell, wherever he walks', () => {
  const b = new Builder();
  b.detail = 2;
  for (const build of [buildOffice, buildStairs]) build(b);
  const p = new Player(), roof = b.solids;
  let top = -99;
  p.addStage('building', roof, []);
  for (let k = 0; k < 14; k++) {
    p.enter('building', new THREE.Vector3(FIRE_DOOR.x, 0, -(WELL.y1 - 0.9)), (k / 14) * Math.PI * 2);
    p.keys.clear();
    for (const key of ['KeyW', 'ShiftLeft', ...(k % 2 ? ['KeyA'] : [])]) p.keys.add(key);
    // Along the walls and up whatever can be climbed, with a new direction every second and a half.
    for (let t = 0; t < 14; t += FRAME) {
      if (Math.floor(t / 1.5) !== Math.floor((t + FRAME) / 1.5)) p.yaw += 1.1 + k * 0.37;
      p.update(FRAME, true);
      const { x, y, z } = p.position, inside = -z < FIRE_DOOR.y - 0.05;
      top = Math.max(top, y);
      if (!inside) break;
      assert.ok(x > WELL.x0 && x < WELL.x1 && -z > WELL.y0, `outside at ${p.position.toArray().map((v) => v.toFixed(2))}`);
      assert.ok(y + 1.75 < WELL.roof - 0.3, `under the roof at ${y}`);
    }
  }
  assert.ok(top < WELL.storey / 2 + 0.2, `the gate ends the way up, but somebody stood at ${top} m`);
});
