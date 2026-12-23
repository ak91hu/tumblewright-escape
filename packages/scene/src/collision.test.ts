import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PREVIEW } from '../../robot-sim/src/course.ts';
import { Builder, buildOffice, buildStairs, FIRE_DOOR, WELL, buildDispatch, buildStudio, buildCanteen, BAR, CANTEEN, LOBBY_EXIT, BENCH, CARRIER, CONSOLE_BELOW, DISPATCH, GATES, laneBack, laneOut, POSTERS, PRINTER, SHEET, STATION, STUDIO, TRAY, buildSuite, buildDirectorChair, buildTargetChair, cellCentre, loosePapers, SORTING_DOOR, SUITE, SUITE_DOOR, buildSorting, chair, obstacle, robotBody, robotHead, STAGES } from './index.ts';

/** Objects may stand on each other but must not cut into each other; 1.5 mm are tolerated for contact. */
const LOOSE = new Set(['chair', 'monitor', 'mug', 'keyboard', 'laptop', 'headphones', 'plant', 'obstacle', 'robot', 'console', 'station', 'sender', 'blower', 'pigeonholes', 'radiator', 'stool', 'printer', 'cloth', 'crate', 'jar', 'bistro', 'counter', 'machine', 'till', 'cake', 'cupboards', 'fridge', 'bench']);

function cuts(b: Builder): string[] {
  const items = b.items!.map(({ name, parts }) => {
    const g = mergeGeometries(parts.map((p) => { const c = new THREE.BufferGeometry(); c.setAttribute('position', p.attributes.position.clone()); c.setIndex(p.index); return c; }))!;
    g.computeBoundingBox();
    return { name, g, box: g.boundingBox!, bvh: undefined as MeshBVH | undefined };
  });
  const found: string[] = [];
  items.forEach((a, i) => {
    if (!LOOSE.has(a.name)) return;
    const box = a.box.clone().expandByScalar(-0.0015), lift = new THREE.Matrix4().makeTranslation(0, 0.0015, 0);
    items.forEach((o, j) => {
      if (i === j || (LOOSE.has(o.name) && j < i) || !box.intersectsBox(o.box)) return;
      o.bvh ??= new MeshBVH(o.g);
      if (o.bvh.intersectsGeometry(a.g, lift)) found.push(`${a.name} (${a.box.getCenter(new THREE.Vector3()).toArray().map((v) => v.toFixed(2))}) cuts ${o.name}`);
    });
  });
  return found;
}

test('no object of the office cuts into another', () => {
  const b = new Builder();
  b.items = [];
  buildOffice(b);
  buildTargetChair(b);
  assert.deepEqual(cuts(b), []);
});

test('no object of the office of the director cuts into another, and every paper ends in order', () => {
  const b = new Builder();
  b.items = [];
  buildSuite(b);
  buildDirectorChair(b);
  assert.deepEqual(cuts(b), []);
  const papers = loosePapers();
  assert.ok(papers.length > 200);
  for (const { from, to } of papers) for (const { at: [x, y, z] } of [from, to]) assert.ok(x > SUITE.x0 && x < SUITE.x1 && y > SUITE.y0 && y < SUITE.y1 && z > 0 && z < SUITE.h, `${x} ${y} ${z}`);
  assert.equal(new Set(papers.map(({ to }) => to.at.slice(0, 2).join())).size, 8, 'eight tidy stacks');
});

test('no object of the sorting room cuts into another', () => {
  const b = new Builder();
  b.items = [];
  buildSorting(b);
  assert.deepEqual(cuts(b), []);
});

test('the way from Meeting 2 through the sorting room to the desk of the director is free', () => {
  const b = new Builder();
  buildOffice(b);
  buildSorting(b);
  buildSuite(b);
  const touched = (x: number, y: number) => b.solids.find((s) => s.center[1] + s.half[1] > 0.1 && Math.abs(x - s.center[0]) < s.half[0] + 0.2 && Math.abs(-y - s.center[2]) < s.half[2] + 0.2);
  assert.equal(SORTING_DOOR.x, SUITE_DOOR.x);
  for (let y = 14; y <= SUITE.y0 + 1.6; y += 0.2) assert.equal(touched(SUITE_DOOR.x, y), undefined, `blocked at y = ${y}`);
  // From the door to the console, and around the belt to the bench.
  for (const [x, y] of [[4.6, 16.4], [2.35, 16.55], [0.4, 16.7], [5.95, 18.7], [2.5, 20], [0.2, 19.8]]) assert.equal(touched(x, y), undefined, `blocked at ${x}, ${y}`);
});

for (const [name, build, room, goals] of [
  ['dispatch', buildDispatch, DISPATCH, [[CONSOLE_BELOW.dispatch.x, CONSOLE_BELOW.dispatch.y - 0.95], ...STATION.x.map((x) => [x, STATION.y - 0.75]), [1.28, -11.4], [0.1, -6.7], [TRAY.x, -9.45]]],
  ['studio', buildStudio, STUDIO, [[CONSOLE_BELOW.studio.x, CONSOLE_BELOW.studio.y - 0.95], [PRINTER.x + 1.35, PRINTER.y], ...POSTERS.x.map((x) => [x, -6.8]), [1.28, -11.4], [5.35, -7]]],
  ['canteen', buildCanteen, CANTEEN, [[CONSOLE_BELOW.canteen.x, CONSOLE_BELOW.canteen.y - 0.95], [LOBBY_EXIT.x, LOBBY_EXIT.y - 0.7], [BAR.x0 + 1, BAR.y - 0.5], [4.35, -8.7], [1.28, -11.4], [1.3, BENCH.y]]],
] as const) test(`${name}: nothing cuts into anything, and every place can be reached from the door`, () => {
  const b = new Builder();
  b.items = [];
  build(b);
  assert.deepEqual(cuts(b), []);
  for (const { center: [x, y, z], half } of b.solids) assert.ok(y - half[1] >= room.z - 0.25 && y + half[1] <= room.z + room.h + 0.1 && x + half[0] < room.x1 + 0.4 && z + half[2] <= 12.21, `a collider leaves the room at ${x}, ${-z}, ${y}`);
  // A person is a circle of 0.25 m on a grid of 0.1 m.
  const walls = b.solids.filter((s) => s.center[1] + s.half[1] > room.z + 0.1), free = (i: number, j: number) => {
    const x = i / 10, y = j / 10;
    return x > room.x0 + 0.25 && x < room.x1 - 0.25 && y > room.y0 && y < room.y1 - 0.25 && !walls.some((s) => Math.abs(x - s.center[0]) < s.half[0] + 0.25 && Math.abs(-y - s.center[2]) < s.half[2] + 0.25);
  };
  const seen = new Set(['3,-118']), queue = [[3, -118]];
  assert.ok(free(3, -118));
  for (const [i, j] of queue) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const id = `${i + di},${j + dj}`; if (!seen.has(id) && free(i + di, j + dj)) { seen.add(id); queue.push([i + di, j + dj]); } }
  for (const [x, y] of goals) assert.ok([...seen].some((id) => { const [i, j] = id.split(',').map(Number); return Math.hypot(i / 10 - x, j / 10 - y) < 0.12; }), `no way to ${x}, ${y}`);
  const labels = b.labels.map((l) => l.id);
  assert.equal(new Set(labels).size, labels.length);
  for (const id of ['console', 'lock', 'door', 'robot', 'entry', 'signal']) assert.ok(b.anchors[id], id);
});

test('carriers fit through their tubes and end where they belong', () => {
  for (const lane of [0, 1, 2]) {
    const out = laneOut(lane), back = laneBack(lane), [x, y] = out.at(-1)!;
    assert.deepEqual([x, y], [STATION.x[lane], STATION.y]);
    assert.deepEqual(back[0], out.at(-1));
    assert.deepEqual(back.at(-1)!.slice(0, 2), [TRAY.x, TRAY.y]);
    for (const way of [out, back]) for (const p of way) assert.ok(p[0] > DISPATCH.x0 + 0.1 && p[0] < DISPATCH.x1 - 0.1 && p[1] > DISPATCH.y0 + 0.1 && p[1] < DISPATCH.y1 - 0.1 && p[2] > 0.9 && p[2] < DISPATCH.h - 0.2);
  }
  assert.ok(CARRIER.l < TRAY.d);
  assert.ok(PRINTER.z - SHEET.h * Math.SQRT1_2 > 0.1);
});

test('a shut grille closes the flight down, an open one leaves nothing in the way', () => {
  const b = new Builder();
  buildStairs(b);
  for (const { x, y, z, w, h } of Object.values(GATES)) {
    assert.ok(x - w / 2 < WELL.x0 + 0.08 && x + w / 2 > FIRE_DOOR.x - 0.12, 'no gap beside it');
    // Its place is free of other colliders, on the landing, right at the first step.
    assert.ok(y > WELL.y1 - 1.8 && y < WELL.y1 - 1.5 && h > 2.2);
    const near = b.solids.filter((s) => !s.pitch && Math.abs(s.center[0] - x) < s.half[0] + w / 2 - 0.15 && Math.abs(-s.center[2] - y) < s.half[2] && s.center[1] + s.half[1] > z + 0.05 && s.center[1] - s.half[1] < z + 2);
    assert.deepEqual(near, []);
  }
});

test('obstacles stay in their cells and the robot touches none of them', () => {
  const b = new Builder();
  b.items = [];
  for (const o of PREVIEW.obstacles) b.item('obstacle', () => b.in(cellCentre(o.x, o.y), 0, () => obstacle(b, o.kind)));
  const blocked = new Set(PREVIEW.obstacles.map((o) => `${o.x},${o.y}`));
  for (let x = 0; x < 10; x++) for (let y = 0; y < 7; y++) if (!blocked.has(`${x},${y}`)) for (const yaw of [0, Math.PI / 4, Math.PI / 2]) {
    const r = new Builder();
    r.items = b.items.slice();
    r.item('robot', () => r.in(cellCentre(x, y), yaw, () => { robotBody(r); r.in([0, 0, 0.58], 0, () => robotHead(r)); }));
    assert.deepEqual(cuts(r).filter((c) => c.includes('robot')), []);
  }
  assert.deepEqual(cuts(b), []);
});

test('the check finds a real intersection', () => {
  const b = new Builder();
  b.items = [];
  b.box('oak', [0, 0, 0.5], [1, 1, 0.1]);
  chair(b, 0.4, 0, 0);
  assert.equal(cuts(b).length, 1);
});

test('the stairwell can be walked from the office to the ground floor', () => {
  const b = new Builder();
  buildOffice(b);
  buildStairs(b);
  const boxes = b.solids.filter((s) => !s.pitch), ramps = b.solids.filter((s) => s.pitch), p = new THREE.Vector3();
  /** Name of the collider that a standing person would touch at a place, feet at height z. */
  const touched = (x: number, y: number, z: number) => boxes.find((s) => [0.3, 0.8, 1.3, 1.6].some((h) => {
    p.set(x, z + h, -y).sub(new THREE.Vector3(...s.center)).applyAxisAngle(new THREE.Vector3(0, 1, 0), -s.yaw);
    return Math.abs(p.x) < s.half[0] + 0.2 && Math.abs(p.y) < s.half[1] && Math.abs(p.z) < s.half[2] + 0.2;
  }));
  const upper = WELL.y1 - 1.8, lower = WELL.y0 + 1.8;
  for (let f = 0; f < 6; f++) for (let k = 0; k <= 12; k++) {
    const down = f % 2 === 0, t = k / 12, z = -(f + t) * 1.65 + 0.05, y = down ? upper + (lower - upper) * t : lower + (upper - lower) * t;
    assert.equal(touched(down ? -0.8 : 1.4, y, z), undefined, `flight ${f + 1} is blocked at ${t.toFixed(2)}`);
  }
  assert.equal(touched(FIRE_DOOR.x, FIRE_DOOR.y - 0.1, 0), undefined, 'the doorway is open');
  assert.ok(ramps.length >= 7);
  // There is floor on both sides of the door.
  const floor = (x: number, y: number) => b.solids.some((s) => Math.abs(x - s.center[0]) <= s.half[0] && Math.abs(-y - s.center[2]) <= s.half[2] && Math.abs(s.center[1] + s.half[1]) < 0.01);
  for (const y of [-11.5, -11.99, -12.1, -12.4, -13.5]) assert.ok(floor(FIRE_DOOR.x, y), `no floor at y = ${y}`);
});

test('every level of detail holds the same parts at the same places', () => {
  for (const [name, stage] of Object.entries(STAGES)) {
    const [near, ...far] = ([0, 1, 2] as const).map((detail) => { const b = new Builder(); b.detail = detail; stage.build(b); return b; });
    for (const b of far) {
      assert.deepEqual(b.anchors, near.anchors, name);
      assert.deepEqual(b.solids, near.solids, name);
      for (const [material, list] of near.parts) {
        const other = b.parts.get(material)!;
        assert.equal(other.length, list.length, `${name}: ${material}`);
        list.forEach((g, i) => {
          g.computeBoundingBox(); other[i].computeBoundingBox();
          const shift = g.boundingBox!.getCenter(new THREE.Vector3()).distanceTo(other[i].boundingBox!.getCenter(new THREE.Vector3()));
          assert.ok(shift < 0.06, `${name}: ${material} ${i} moves by ${shift.toFixed(3)} m`);
        });
      }
    }
  }
});
