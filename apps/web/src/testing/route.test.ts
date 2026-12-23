import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Builder, buildCanteen, buildDispatch, buildOffice, buildSorting, buildStairs, buildStudio, buildSuite, CANTEEN, CONSOLE_BELOW, DISPATCH, FIRE_DOOR, SORTING_DOOR, STUDIO, SUITE_DOOR, WELL, type Solid } from '@tumblewright/scene';
import { flights, route } from '../game/route';

const b = new Builder();
b.detail = 2;
for (const build of [buildOffice, buildStairs, buildSorting, buildSuite, buildDispatch, buildStudio, buildCanteen]) build(b);
type Place = [number, number];
const wall = (x: number, y: number, w: number, d: number): Solid => ({ center: [x, 1.5, -y], half: [w / 2, 1.5, d / 2], yaw: 0 });
/** Distance of a place to the nearest thing that blocks a person. */
const room = (solids: Solid[], [x, y]: Place, floor: number) => Math.min(...solids.filter((s) => !s.pitch && s.center[1] + s.half[1] > floor + 0.3 && s.center[1] - s.half[1] < floor + 1.6).map((s) => {
  const dx = x - s.center[0], dy = y + s.center[2], cos = Math.cos(s.yaw), sin = Math.sin(s.yaw);
  return Math.hypot(Math.max(0, Math.abs(dx * cos + dy * sin) - s.half[0]), Math.max(0, Math.abs(dy * cos - dx * sin) - s.half[2]));
}));
const walk = (solids: Solid[], from: Place, to: Place, floor = 0) => {
  const way = route(solids, from, to, floor);
  assert.ok(way, `no way from ${from} to ${to}`);
  for (let i = 0, a = way[0]; i < way.length; a = way[i++]) for (let k = 0; k <= 1; k += 0.05) { const p: Place = [a[0] + (way[i][0] - a[0]) * k, a[1] + (way[i][1] - a[1]) * k]; assert.ok(room(solids, p, floor) > 0.12, `the way touches something at ${p.map((v) => v.toFixed(2))}`); }
  return way.at(-1)!;
};
const near = (a: Place, c: Place, d: number) => assert.ok(Math.hypot(a[0] - c[0], a[1] - c[1]) < d, `${a} is not near ${c}`);

test('one click leads from the stairwell to the sorting room and on to the director', () => {
  const start: Place = [FIRE_DOOR.x, FIRE_DOOR.y + 1.2], doorway: Place = [SORTING_DOOR.x, 13], console: Place = [2.35, 16.55], desk: Place = [SUITE_DOOR.x, 23];
  near(walk(b.solids, start, doorway), doorway, 0.4);
  near(walk(b.solids, doorway, console), console, 0.4);
  near(walk(b.solids, console, desk), desk, 0.4);
});

test('in the rooms below, one click leads from the landing to the console and back', () => {
  const landing: Place = [FIRE_DOOR.x, FIRE_DOOR.y - 0.9];
  for (const [{ z }, { x, y }] of [[DISPATCH, CONSOLE_BELOW.dispatch], [STUDIO, CONSOLE_BELOW.studio], [CANTEEN, CONSOLE_BELOW.canteen]] as const) {
    const console: Place = [x, y - 0.8];
    near(walk(b.solids, landing, console, z), console, 0.4);
    near(walk(b.solids, console, landing, z), landing, 0.4);
  }
});

test('a closed door ends the way, and a click on furniture stops in front of it', () => {
  const box: Solid[] = [wall(0, 2, 12, 0.2), wall(0, -2, 12, 0.2), wall(-6, 0, 0.2, 4.2), wall(6, 0, 0.2, 4.2)];
  assert.equal(route(box, [0, 0], [0, 6]), undefined);
  const end = walk([...box, wall(3, 0, 1, 1)], [-4, 0], [3, 0]);
  near(end, [3, 0], 1.2);
  walk([...box, wall(0, 0.6, 0.4, 2.6)], [-3, 0.5], [3, 0.5]);
});

test('in the stairwell the way turns at every landing, down and up, from wherever the player stands', () => {
  const floors = [0, 1, 2, 3].map((f) => -f * WELL.storey), door: Place = [FIRE_DOOR.x, FIRE_DOOR.y - 0.5];
  for (const [i, from] of floors.entries()) for (const [k, to] of floors.entries()) {
    const way = flights([...door, from], to);
    assert.equal(way.length, Math.abs(i - k) * 4, `storey ${i} to ${k}`);
    // No leg goes through the railing in the middle.
    for (let n = 1; n < way.length; n++) assert.ok(way[n][0] === way[n - 1][0] || way[n][1] === way[n - 1][1], `storey ${i} to ${k}, leg ${n}`);
  }
  // Half way down the second flight only the rest is left.
  const middle = (WELL.y0 + WELL.y1) / 2, below = flights([FIRE_DOOR.x + 1.1, middle, -2.5], -WELL.storey);
  assert.deepEqual(below, [[FIRE_DOOR.x + 1.1, WELL.y1 - 0.9]]);
  assert.equal(flights([FIRE_DOOR.x + 1.1, middle, -2.5], 0).length, 3);
});
