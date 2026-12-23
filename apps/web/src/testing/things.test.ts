import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { type Hard, LOOSE, type Movable, type Solid, type StageName, type Thing } from '@tumblewright/scene';
import { type Belongings, Swept } from '../engine/loose';
import type { World } from '../engine/world';
import { Player } from '../game/player';
import { Things } from '../game/things';
import { useSettings } from '../settings';

const FRAME = 1 / 60, FLOOR: Solid = { center: [0, -0.5, 0], half: [30, 0.5, 30], yaw: 0 };
const CARPET: Hard = { at: [0, -0.5, 0], turn: [0, 0, 0, 1], half: [30, 0.5, 30], m: 'carpet' };
/** Four pieces are enough to see that something breaks. */
const table = Object.fromEntries(Object.keys(LOOSE).filter((k) => LOOSE[k].brittle).map((k) => [k, [0, 1, 2, 3].map((i) => ({ at: [i * 0.02, 0.03, 0] as [number, number, number], hull: [0, 0, 0, 0.02, 0, 0, 0, 0.02, 0, 0, 0, 0.02], share: 0.25 }))]));

/** An empty office with the given things, seen by a player at its middle who looks north. */
function office(things: Thing[], hard: Hard[] = [CARPET], solids: Solid[] = []) {
  const player = new Player(), camera = new THREE.PerspectiveCamera(), drawn = new Map<number, THREE.Vector3>(), pieces = new Set<object>();
  const loose = { things, move: (i: number, at: THREE.Vector3) => drawn.set(i, at.clone()), hide: (i: number) => drawn.delete(i), add: () => 100, reset: () => drawn.clear(), shards: { place: (s: object) => pieces.add(s), remove: (s: object) => pieces.delete(s) } };
  const all = new Things({ stages: new Map<StageName, unknown>([['office', { hard, loose }]]) } as unknown as World, player);
  player.addStage('building', [FLOOR, ...solids], []);
  player.arm(table);
  player.onForce = () => all.carry(camera);
  player.around = () => all.obstacles();
  all.room('office');
  player.enter('building', new THREE.Vector3(0, 0, 0), 0);
  const run = (seconds: number, ...keys: string[]) => {
    player.keys.clear();
    for (const k of keys) player.keys.add(k);
    for (let t = 0; t < seconds; t += FRAME) { player.update(FRAME, true); player.placeCamera(camera, FRAME); camera.updateMatrixWorld(); all.update(FRAME, camera); all.look(camera); }
  };
  /** Turns the eyes to a place. */
  const face = (x: number, y: number, z: number) => { player.yaw = Math.atan2(-x, -z); player.pitch = Math.atan2(y - camera.position.y, Math.hypot(x, z)); run(0.1); };
  run(0.3);
  return { player, camera, all, drawn, pieces, run, face, first: () => player.tumble!.things[0] as Movable };
}
const thing = (kind: string, x: number, y: number, z: number): Thing => ({ kind, at: [x, y, z], yaw: 0 });

before(async () => { await Player.ready(); useSettings.getState().set({ sway: 0, reduceMotion: false, fov: 70, sensitivity: 1, invertY: false }); });

test('a chair rolls out of the way of a walking player', () => {
  const o = office([thing('chair', 0.1, 0, -1.6)]), from = o.first().at.clone();
  assert.ok(from.distanceTo(new THREE.Vector3(0.1, 0, -1.6)) < 0.03, 'it stands still until somebody comes');
  o.run(2.2, 'KeyW');
  assert.ok(-o.player.position.z > 1.8, `the player got to ${-o.player.position.z}`);
  assert.ok(o.first().at.distanceTo(from) > 0.4, 'it has been pushed');
  assert.ok(o.drawn.get(0)!.distanceTo(o.first().at) < 0.05, 'the picture follows');
});

test('a mug is picked up, carried along, put down and thrown to pieces', () => {
  const block: Hard = { at: [0, 0.4, -1], turn: [0, 0, 0, 1], half: [0.4, 0.4, 0.2], m: 'laminate' }, wall: Hard = { at: [0, 1.5, 4], turn: [0, 0, 0, 1], half: [5, 1.5, 0.1], m: 'concrete' };
  const o = office([thing('mug', 0, 0.8, -1)], [CARPET, block, wall]);
  o.face(0, 0.85, -1);
  assert.equal(o.all.target, o.first());
  o.all.use();
  assert.equal(o.all.held, o.first());
  o.player.yaw = Math.PI;
  o.player.pitch = 0;
  o.run(1);
  assert.ok(o.first().at.z > 0.4 && o.first().at.y > 0.9, `it is held before the eyes, not at ${o.first().at.toArray()}`);
  o.all.use();
  o.run(2);
  assert.equal(o.all.held, undefined, 'the hands have set it down');
  assert.ok(o.first().at.y < 0.1 && o.first().health === 1, 'and not let it fall');
  o.face(o.first().at.x, 0.05, o.first().at.z);
  o.all.use();
  assert.ok(o.all.held);
  o.player.pitch = 0;
  o.run(0.8);
  o.all.hurl(o.camera);
  o.run(1.5);
  assert.ok(o.first().gone, 'a wall is not');
  assert.equal(o.drawn.has(0), false);
  assert.equal(o.pieces.size, 4);
});

test('a chair is dragged along on the floor, and falls over when it is shoved', () => {
  const o = office([thing('chair', 0, 0, -1.2)]);
  o.face(0, 0.6, -1.2);
  o.all.use();
  assert.ok(o.all.held);
  o.run(1.5, 'KeyS');
  assert.ok(o.player.position.z > 1 && o.first().at.z - o.player.position.z > -1.6, 'it comes along');
  assert.ok(o.first().at.y < 0.08, 'and stays on the floor');
  o.all.hurl(o.camera);
  o.run(2);
  assert.ok(new THREE.Vector3(0, 1, 0).applyQuaternion(o.first().turn).y < 0.6);
});

test('what stands in the way is walked around, and a new game puts everything back', () => {
  const o = office([thing('chair', 0, 0, -2)]);
  assert.ok(o.player.walkTo(new THREE.Vector3(0, 1, -4)));
  o.run(4);
  assert.ok(-o.player.position.z > 3.4 && o.first().at.distanceTo(new THREE.Vector3(0, 0, -2)) < 0.1, `${o.first().at.toArray()}`);
  o.all.hurl(o.camera);
  o.all.reset();
  assert.equal(o.player.tumble!.things.length, 0);
  o.run(0.1);
  assert.ok(o.first().at.distanceTo(new THREE.Vector3(0, 0, -2)) < 0.02);
});

test('the flood plays forwards and backwards, and hands over what it has left', () => {
  // A chair slides one metre in three frames, and a vase breaks in the second one.
  const frames = [[0, 0, 0], [500, 0, 0], [1000, 0, 0], [2000, 800, 0], [2000, 400, 0], [2000, 400, 0], [2100, 0, 0]].map((p) => [...p, 0, 0, 0, 32767]);
  const words = new Uint16Array(frames.length * 7);
  for (const [at, n] of [[0, 3], [3, 2], [5, 2]]) for (let k = 0; k < n * 7; k++) words[at * 7 + k] = frames[at + Math.floor(k / 7)][k % 7] - (k < 7 ? 0 : frames[at + Math.floor(k / 7) - 1][k % 7]);
  const swept = new Swept({ things: [{ i: 4, from: 0, n: 3, at: 0 }, { i: 7, from: 0, n: 2, at: 3, gone: 1 }], rests: [], pieces: [{ kind: 'vase', index: 2, from: 1, n: 2, at: 5 }], impacts: [] } as unknown as ConstructorParameters<typeof Swept>[0], words);
  const places = new Map<number, number>(), pieces = new Set<object>();
  const room = { move: (i: number, at: THREE.Vector3) => places.set(i, at.x), hide: (i: number) => places.delete(i), shards: { place: (s: object) => pieces.add(s), remove: (s: object) => pieces.delete(s) } } as unknown as Belongings;
  swept.update(-1, room);
  assert.deepEqual([[...places], pieces.size], [[[4, 0], [7, 2]], 0]);
  swept.update(0.025, room);
  assert.ok(Math.abs(places.get(4)! - 0.25) < 1e-6, 'between two frames it is half way');
  swept.update(99, room);
  assert.deepEqual([[...places], pieces.size], [[[4, 1]], 1]);
  assert.deepEqual(swept.end().map((e) => [e.index, e.gone, e.at.x]), [[4, false, 1], [7, true, 2]]);
  swept.update(0.05, room);
  assert.equal(places.get(4), 1, 'whoever has taken over is not disturbed');
  swept.update(-1, room);
  assert.deepEqual([places.get(7), pieces.size], [2, 0]);
  swept.update(0.05, room);
  const [chair] = swept.end();
  assert.ok(Math.abs(chair.at.x - 0.5) < 1e-6 && Math.abs(chair.speed.x - 10) < 1e-6, 'what still drifts keeps its speed');
});
