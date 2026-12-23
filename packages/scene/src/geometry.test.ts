import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Builder, buildDirectorChair, buildOutside, buildTargetChair, OFFICE, PALETTE, PATTERNED, PROBES, SHARP, STAGES, surface, type MaterialName, type StageName } from './index.ts';

const stages = Object.keys(STAGES) as StageName[];
const built = (name: StageName, detail: 0 | 1 | 2 = 0) => { const b = new Builder(); b.detail = detail; STAGES[name].build(b); return b; };

test('every mesh is sound: real numbers, whole triangles, normals of length one wherever something can be seen', () => {
  for (const name of stages) for (const detail of [0, 1, 2] as const) for (const [material, list] of built(name, detail).parts) list.forEach((g, i) => {
    const where = `${name} ${detail}: ${material} ${i}`, { position, normal } = g.attributes, index = g.index!;
    assert.ok(position.count > 0 && index.count > 0 && index.count % 3 === 0, where);
    for (const a of Object.values(g.attributes)) { assert.equal(a.count, position.count, where); for (const v of a.array) if (!Number.isFinite(v)) assert.fail(`${where}: not a number`); }
    for (const v of index.array) if (v >= position.count) assert.fail(`${where}: a corner that does not exist`);
    // Rounded shapes end in triangles without an area; nobody sees their normals.
    const length = (k: number) => Math.hypot(normal.getX(k), normal.getY(k), normal.getZ(k)), corner = (k: number) => new THREE.Vector3().fromBufferAttribute(position, k);
    for (let k = 0; k < index.count; k += 3) {
      const t = [index.getX(k), index.getX(k + 1), index.getX(k + 2)];
      if (t.some((c) => Math.abs(length(c) - 1) > 0.02) && new THREE.Triangle(corner(t[0]), corner(t[1]), corner(t[2])).getArea() > 1e-10) assert.fail(`${where}: normal of length ${t.map((c) => length(c).toFixed(3))}`);
    }
  });
});

test('building a stage twice gives the same stage', () => {
  for (const name of stages) {
    const a = built(name), b = built(name);
    assert.deepEqual([...a.parts.keys()], [...b.parts.keys()], name);
    for (const [material, list] of a.parts) list.forEach((g, i) => assert.deepEqual(g.attributes.position.array, b.parts.get(material)![i].attributes.position.array, `${name}: ${material} ${i}`));
    assert.deepEqual([a.anchors, a.solids, a.labels], [b.anchors, b.solids, b.labels]);
  }
});

test('the pictures of every patterned surface come with its stage', () => {
  for (const name of stages) {
    const b = built(name);
    if (name === 'office') buildTargetChair(b);
    if (name === 'suite') buildDirectorChair(b);
    const missing = [...b.parts.keys()].filter((m) => { const { tex } = surface(m); return tex && tex.kind !== 'noise' && !PATTERNED[name].includes(m); });
    assert.deepEqual(missing, [], name);
  }
  for (const m of SHARP) assert.ok(Object.values(PATTERNED).some((list) => list.includes(m)), m);
});

/** What the game draws on or looks for by its name. Exit signs and screen savers repeat. */
const SINGLE = ['board', 'countdown', 'eye', 'interlock', 'keypad', 'lockscreen', 'note', 'photos', 'sorter', 'standup', 'whiteboardRobot'];

test('screens and notes of the puzzles exist once, and every picture has a size', () => {
  const ids = stages.flatMap((name) => built(name).labels.map((l) => l.id));
  for (const id of SINGLE) assert.equal(ids.filter((x) => x === id).length, 1, id);
  for (const name of stages) {
    const { labels } = built(name);
    for (const { id, size, quaternion } of labels) { assert.ok(size[0] > 0 && size[1] > 0, id); assert.ok(Math.abs(Math.hypot(...quaternion) - 1) < 1e-3, id); }
  }
});

test('nothing a player can walk into is flat, endless or lost', () => {
  for (const name of stages) for (const { center, half, yaw } of built(name).solids) assert.ok(half.every((h) => h > 0 && h < 200) && [...center, yaw].every((v) => Number.isFinite(v) && Math.abs(v) < 500), `${name}: ${center} ${half}`);
});

test('the light of every stage is measured inside its room', () => {
  for (const name of stages) { const { min, max, res } = STAGES[name].volume; for (let i = 0; i < 3; i++) assert.ok(max[i] > min[i] && Number.isInteger(res[i]) && res[i] >= 2, name); }
  assert.ok(Object.keys(PROBES).length > 0);
});

test('the colours of all surfaces are physically possible', () => {
  for (const [name, s] of Object.entries(PALETTE) as [MaterialName, ReturnType<typeof surface>][]) {
    for (const c of [s.c, s.c2 ?? s.c]) assert.ok(c.every((v) => v >= 0 && v <= 1), name);
    assert.ok(s.rough >= 0 && s.rough <= 1 && (s.metal ?? 0) >= 0 && (s.metal ?? 0) <= 1, name);
  }
});

test('no leaf and no twig of the trees outside comes near the glass, not even the large ones that stand for several from afar', () => {
  const b = new Builder();
  buildOutside(b);
  // Cards that remain in the simpler models are up to 2.35 times as large (BEHIND_GLASS in tools/assets/models.mjs).
  let nearest = Infinity;
  for (const g of b.parts.get('leaves')!) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 4) { let middle = 0; for (let v = 0; v < 4; v++) middle += p.getX(i + v) / 4; for (let v = 0; v < 4; v++) nearest = Math.min(nearest, middle + (p.getX(i + v) - middle) * 2.35); }
  }
  for (const g of b.parts.get('bark')!) for (let i = 0; i < g.attributes.position.count; i++) nearest = Math.min(nearest, g.attributes.position.getX(i));
  assert.ok(nearest > OFFICE.x1 + 0.7, `${(nearest - OFFICE.x1).toFixed(2)} m from the glass`);
  assert.ok(nearest < OFFICE.x1 + 5, 'but the windows still look into the trees');
});
