import { before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Builder, buildOffice, buildStairs, FIRE_DOOR, WELL, type Solid } from '@tumblewright/scene';
import { Door } from '../engine/door';
import { Player } from '../game/player';
import { flights } from '../game/route';
import { useSettings } from '../settings';

const block = (x: number, y: number, w: number, d: number, top = 3): Solid => ({ center: [x, top / 2, -y], half: [w / 2, top / 2, d / 2], yaw: 0 });
const FLOOR: Solid = { center: [0, -0.5, 0], half: [30, 0.5, 30], yaw: 0 };
const FRAME = 1 / 60;
const settings = { sway: 1, reduceMotion: false, fov: 70, sensitivity: 1, invertY: false };
/** A body in a hall of its own, looking north. */
function body(solids: Solid[] = [], doors: Door[] = [], at: [number, number] = [0, 0]) {
  const p = new Player();
  p.addStage('hall', [FLOOR, ...solids], doors);
  p.enter('hall', new THREE.Vector3(at[0], 0, -at[1]), 0);
  return p;
}
const wait = (p: Player, seconds: number, dt = FRAME, each?: (p: Player) => void) => { for (let t = 0; t < seconds - dt / 2; t += dt) { p.update(dt, true); each?.(p); } };
const hold = (p: Player, ...keys: string[]) => { p.keys.clear(); for (const k of keys) p.keys.add(k); };
const north = (p: Player) => -p.position.z;

before(() => Player.ready());
beforeEach(() => useSettings.getState().set(settings));

test('ahead is faster than sideways, sideways faster than backwards, and no direction wins by pressing two keys', () => {
  const speed = (...keys: string[]) => { const p = body(); hold(p, ...keys); wait(p, 1.5); return p.moving; };
  const [ahead, side, back, slanted] = [speed('KeyW'), speed('KeyD'), speed('KeyS'), speed('KeyW', 'KeyD')];
  assert.ok(ahead > side && side > back && back > 1, `${ahead} ${side} ${back}`);
  assert.ok(slanted <= ahead + 0.01, 'two keys together are no trick');
  assert.ok(speed('ArrowUp') === ahead && speed('KeyW', 'KeyS') < 0.01);
});

test('a body needs a moment to start and to stop, and never jumps', () => {
  const p = body(), speeds: number[] = [];
  hold(p, 'KeyW');
  wait(p, 1.2, FRAME, () => speeds.push(p.moving));
  assert.ok(speeds[0] < 0.5, 'the first frame is not at full speed');
  for (let i = 1; i < speeds.length; i++) assert.ok(speeds[i] - speeds[i - 1] < 0.3 && speeds[i] > speeds[i - 1] - 0.05, `frame ${i}`);
  hold(p);
  const from = north(p);
  wait(p, 0.8);
  assert.ok(p.moving < 0.02 && north(p) - from > 0.03 && north(p) - from < 0.6, `rolls out over ${north(p) - from} m`);
});

test('running builds up, works only ahead, and wet clothes slow down', () => {
  const run = (keys: string[], soaked = 0) => { const p = body(); p.soaked = soaked; hold(p, ...keys); wait(p, 2); return p.moving; };
  const walk = run(['KeyW']), sprint = run(['KeyW', 'ShiftLeft']);
  assert.ok(sprint > walk * 1.6);
  assert.ok(Math.abs(run(['KeyS', 'ShiftLeft']) - run(['KeyS'])) < 0.01);
  assert.ok(run(['KeyW'], 1) < walk * 0.95);
});

test('a slow computer walks as far as a fast one', () => {
  const far = [1 / 25, 1 / 60, 1 / 144].map((dt) => { const p = body(); hold(p, 'KeyW'); wait(p, 4, dt); return north(p); });
  assert.ok(Math.max(...far) - Math.min(...far) < 0.25, far.join(' '));
});

test('walls stop the body, and it slides along them', () => {
  const p = body([block(0, 3, 20, 0.2)]);
  hold(p, 'KeyW');
  wait(p, 3);
  assert.ok(north(p) > 2.5 && north(p) < 2.9, `${north(p)}`);
  p.yaw = -0.8;
  const x = p.position.x;
  wait(p, 1.5);
  assert.ok(p.position.x > x + 1 && north(p) < 2.9, 'goes on along the wall');
});

test('a door lets nobody through until it opens', () => {
  const door = new Door(new THREE.Group(), block(0, 3, 1.2, 0.1), () => {}), p = body([block(-5.6, 3, 10, 0.1), block(5.6, 3, 10, 0.1)], [door]);
  hold(p, 'KeyW');
  wait(p, 2.5);
  assert.ok(north(p) < 3);
  door.set(true);
  wait(p, 2);
  assert.ok(north(p) > 4);
});

/** A leaf that hangs on the left of its opening and swings away from the player. */
const leaf = () => { const group = new THREE.Group(); group.position.set(-0.5, 0, -3); return new Door(group, block(0, 3, 1, 0.05, 2), (o) => { group.rotation.y = o * 1.6; }, 2, 'wood'); };
test('a leaf turns after the lever, slows down before its stop, and stands in the way where it ends', () => {
  const door = leaf(), at: number[] = [];
  door.set(true);
  for (let t = 0; t < 2.1; t += FRAME) { door.update(FRAME); at.push(door.group.rotation.y / 1.6); }
  assert.ok(at[10] === 0, 'the lever goes first');
  assert.equal(door.open, 1);
  assert.equal(at.at(-1), 1);
  assert.ok(Math.max(...at.slice(1).map((v, i) => Math.abs(v - at[i]))) < 0.04, 'it never jumps');
  const { center: [x, , z], yaw } = door.leaf;
  assert.ok(Math.abs(x + 0.5) < 0.05 && Math.abs(z + 3.5) < 0.05 && Math.abs(yaw - 1.6) < 1e-6);
  // Through the opening there is a way; into the leaf there is none.
  const walls = [block(-5.5, 3, 10, 0.1), block(5.5, 3, 10, 0.1)], through = body(walls, [door]), against = body([], [door], [-3, 3.5]);
  hold(through, 'KeyW');
  wait(through, 4);
  assert.ok(north(through) > 4, `${north(through)}`);
  against.yaw = -Math.PI / 2;
  hold(against, 'KeyW');
  wait(against, 4);
  assert.ok(against.position.x < -0.6, `${against.position.x}`);
});

test('low steps are climbed, a table is not', () => {
  const steps = body([block(0, 3, 4, 1, 0.12), block(0, 5, 4, 3, 0.24)]), table = body([block(0, 3, 4, 1, 0.75)]);
  for (const p of [steps, table]) { hold(p, 'KeyW'); wait(p, 2); }
  assert.ok(Math.abs(steps.position.y - 0.24) < 0.03, `${steps.position.y}`);
  assert.ok(table.position.y < 0.03 && north(table) < 2.5);
});

test('every step is heard while the body moves, faster when it runs, and none while it stands', () => {
  const steps = (keys: string[]) => { const p = body(); let n = 0; p.onStep = () => n++; hold(p, ...keys); wait(p, 4); return n; };
  const walk = steps(['KeyW']), run = steps(['KeyW', 'ShiftLeft']);
  assert.ok(walk >= 6 && walk <= 13, `${walk} steps in four seconds`);
  assert.ok(run > walk);
  assert.equal(steps([]), 0);
});

test('the mouse turns the head, a jump of the pointer does not, and nobody looks through the own neck', () => {
  const p = body();
  p.look(100, 0);
  assert.ok(p.yaw < 0);
  const { yaw } = p;
  p.look(4000, 0);
  p.look(0, -900);
  assert.deepEqual([p.yaw, p.pitch], [yaw, 0]);
  for (let i = 0; i < 20; i++) p.look(0, 300);
  assert.equal(p.pitch, -1.45);
  useSettings.getState().set({ invertY: true, sensitivity: 2 });
  const q = body();
  q.look(100, 100);
  assert.ok(q.pitch > 0 && Math.abs(q.yaw - 2 * yaw) < 1e-9);
});

test('steps move the camera only by millimetres, and not at all with reduced motion', () => {
  const swing = (more: object) => {
    useSettings.getState().set({ ...settings, ...more });
    const p = body(), camera = new THREE.PerspectiveCamera(), up: number[] = [], roll: number[] = [];
    hold(p, 'KeyW', 'KeyD', 'ShiftLeft');
    wait(p, 3, FRAME, () => { p.placeCamera(camera, FRAME); up.push(camera.position.y - p.position.y - p.eye); roll.push(Math.abs(camera.rotation.z)); });
    return [Math.max(...up) - Math.min(...up), Math.max(...roll)];
  };
  const [up, roll] = swing({});
  assert.ok(up > 0.004 && up < 0.05, `${up} m`);
  assert.ok(roll > 0 && roll < 0.03, `${roll} rad`);
  for (const calm of [{ reduceMotion: true }, { sway: 0 }]) for (const v of swing(calm)) assert.ok(v < 1e-6, JSON.stringify(calm));
});

test('the camera glides to the eyes, and jumps there for those who asked for calm', () => {
  const start = (more: object) => {
    useSettings.getState().set({ ...settings, sway: 0, ...more });
    const p = body(), camera = new THREE.PerspectiveCamera();
    camera.position.set(1, 1.2, -1);
    p.glideFrom(camera);
    p.placeCamera(camera, FRAME);
    const first = camera.position.distanceTo(new THREE.Vector3(0, p.eye, 0));
    for (let i = 0; i < 60; i++) p.placeCamera(camera, FRAME);
    return [first, camera.position.distanceTo(new THREE.Vector3(0, p.eye, 0))];
  };
  const [first, last] = start({});
  assert.ok(first > 1 && last < 1e-6);
  assert.ok(start({ reduceMotion: true })[0] < 1e-6);
});

test('click to move goes round furniture, looks at the target, and any key takes over', () => {
  const p = body([block(0, 3, 3, 1), block(0, 12, 30, 0.2), block(0, -4, 30, 0.2), block(-9, 4, 0.2, 18), block(9, 4, 0.2, 18)]), to = new THREE.Vector3(0, 0, -6);
  assert.ok(p.walkTo(to));
  let left = 12;
  for (; p.walking && left > 0; left -= FRAME) p.update(FRAME, true);
  assert.ok(!p.walking && Math.hypot(p.position.x, p.position.z + 6) < 0.6, `ends at ${p.position.x} ${north(p)}`);
  assert.ok(!p.walkTo(new THREE.Vector3(0, 0, -20)), 'there is no way through the wall');
  assert.ok(p.walkTo(new THREE.Vector3(0, 0, 0)));
  hold(p, 'KeyA');
  p.update(FRAME, true);
  assert.ok(!p.walking);
});

test('an even walk never hangs, on the floor as on a slope, at any frame rate', () => {
  const ramp: Solid = { center: [0, 0, -14], half: [3, 0.1, 6], yaw: 0, pitch: 0.5 };
  for (const [solids, least] of [[[], 2.2], [[ramp], 1.6]] as const) for (const yaw of solids.length ? [0] : [0, 0.4, 1.1, 2, 3.3, 4.5]) for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
    const p = body([...solids]);
    p.yaw = yaw;
    hold(p, 'KeyW');
    wait(p, 1, dt);
    wait(p, 4, dt, () => assert.ok(p.moving > least, `${p.moving} m/s at ${north(p)} m, direction ${yaw}, ${Math.round(1 / dt)} frames`));
  }
});

test('whoever steps off an edge falls, lands with a thud and stands', () => {
  const p = body([block(0, 0, 3, 3, 1)]), forces: number[] = [];
  p.moveTo(new THREE.Vector3(0, 1, 0));
  p.onStep = (f) => forces.push(f);
  hold(p, 'KeyW');
  wait(p, 2);
  assert.ok(Math.abs(p.position.y) < 0.05 && forces.includes(1.5), `${p.position.y} m, ${forces}`);
});

test('the stairs lead on foot from the landing of the office to the ground floor and up again', () => {
  const b = new Builder();
  b.detail = 2;
  for (const build of [buildOffice, buildStairs]) build(b);
  const p = new Player(), upper = WELL.y1 - 0.9, lower = WELL.y0 + 0.9, way = Array.from({ length: 6 }, (_, f): [number, number][] => { const x = f % 2 ? 1.4 : -0.8; return [[x, f % 2 ? lower : upper], [x, f % 2 ? upper : lower]]; }).flat();
  p.addStage('building', b.solids, []);
  p.enter('building', new THREE.Vector3(FIRE_DOOR.x, 0, -upper), 0);
  hold(p, 'KeyW');
  const go = (places: [number, number][]) => { for (const [x, y] of places) {
    let left = 12;
    for (; left > 0 && Math.hypot(x - p.position.x, y - north(p)) > 0.25; left -= FRAME) { p.yaw = Math.atan2(p.position.x - x, p.position.z + y); p.update(FRAME, true); }
    assert.ok(left > 0, `stuck at ${p.position.toArray().map((v) => v.toFixed(2))} on the way to ${x}, ${y}`);
  } };
  go(way);
  assert.ok(Math.abs(p.position.y + 9.9) < 0.15, `ends at ${p.position.y} m`);
  go(way.reverse());
  assert.ok(Math.abs(p.position.y) < 0.15, `is back at ${p.position.y} m`);
});

test('one key leads down the stairs to each of the rooms and up again', () => {
  const b = new Builder();
  b.detail = 2;
  for (const build of [buildOffice, buildStairs]) build(b);
  const p = new Player(), door = FIRE_DOOR.y - 0.7;
  p.addStage('building', b.solids, []);
  p.enter('building', new THREE.Vector3(FIRE_DOOR.x, 0, -door), 0);
  for (const storey of [1, 2, 3, 1, 0]) {
    const to = -storey * WELL.storey;
    p.follow([...flights([p.position.x, north(p), p.position.y], to), [FIRE_DOOR.x, door]], new THREE.Vector3(FIRE_DOOR.x, to + 1.7, -FIRE_DOOR.y));
    let left = 40;
    for (; p.walking && left > 0; left -= FRAME) p.update(FRAME, true);
    assert.ok(left > 0 && Math.abs(p.position.y - to) < 0.15 && Math.hypot(p.position.x - FIRE_DOOR.x, north(p) - door) < 0.6, `storey ${storey}: ends at ${p.position.toArray().map((v) => v.toFixed(2))}`);
  }
});
