import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import type { World } from '../engine/world';
import { Prologue } from '../game/prologue';
import type { Player } from '../game/player';
import { game, set } from '../game/store';
import { useSettings } from '../settings';

const FRAME = 1 / 60;
/** The flooded stairwell without its pictures: only what the story touches. */
function start(more: object = {}) {
  useSettings.getState().set({ rhythmHold: false, holdMode: 'hold', reduceMotion: false, fov: 70, ...more });
  const doors: boolean[] = [], player = { yaw: 0, pitch: 0, keys: new Set<string>(), stick: { x: 0, z: 0, run: false } }, water = { level: 0, edge: 0, reset() {}, update() {}, height: () => 0 };
  const world = { time: 10, water, surge: { update() {} }, updateShadows() {}, pushBar: new THREE.Group(), stages: new Map([['stairs', { doors: { fire: { set: (open: boolean) => doors.push(open) } } }]]) };
  let done = 0;
  const p = new Prologue(world as unknown as World, player as unknown as Player, () => { done++; }), camera = new THREE.PerspectiveCamera();
  p.start();
  const run = (seconds: number, until?: () => boolean) => { let t = 0; for (; t < seconds && !until?.(); t += FRAME) { world.time += FRAME; p.update(FRAME, camera); } return t; };
  return { p, player, camera, doors, run, done: () => done };
}
/** Presses the key on the beat until the swimmer has found the rhythm. */
const tap = ({ p, run }: ReturnType<typeof start>) => { for (let i = 0; i < 12 && game().mode === 'float'; i++) { run(4, () => !p.diving && p.beat >= 0.78 && p.beat < 0.86); p.key('Space', true); p.key('Space', false); run(0.3); } };
/** Swims towards the door. */
const swim = ({ player, run }: ReturnType<typeof start>) => { player.yaw = 0; player.keys.add('KeyW'); const t = run(40, () => game().mode !== 'swim'); player.keys.clear(); return t; };

beforeEach((t) => { (t as unknown as { mock: { timers: { enable(o: object): void } } }).mock.timers.enable({ apis: ['setTimeout'] }); });

test('six strokes on the beat, a short swim and a long push lead into the office', () => {
  const s = start();
  tap(s);
  assert.equal(game().mode, 'swim');
  swim(s);
  assert.equal(game().mode, 'push');
  s.p.key('KeyE', true);
  s.run(20, () => game().mode === 'cutscene');
  assert.equal(game().mode, 'cutscene');
  assert.deepEqual(s.doors, [false, true], 'the door gives way');
  s.run(12, () => s.done() > 0);
  assert.equal(s.done(), 1);
  s.run(1);
  assert.equal(s.done(), 1, 'it ends only once');
});

test('nobody drowns: whoever does nothing is carried on, and the breath never runs out', () => {
  const s = start();
  let least = 100;
  s.run(60, () => { least = Math.min(least, s.p.breath); return game().mode === 'swim'; });
  assert.equal(game().mode, 'swim');
  s.player.keys.add('ShiftLeft').add('KeyD');
  s.run(30, () => { least = Math.min(least, s.p.breath); return false; });
  assert.ok(least >= 9, `${least}`);
});

test('a stroke beside the beat goes under, and one press counts once', () => {
  const s = start(), heard: string[] = [];
  s.p.feedback = (k) => heard.push(k);
  s.run(6, () => !s.p.diving && s.p.beat > 0.2 && s.p.beat < 0.4);
  const { breath } = s.p;
  s.p.key('Space', true);
  s.p.key('Space', true);
  assert.deepEqual(heard, ['miss']);
  assert.ok(s.p.diving && s.p.breath < breath);
});

test('one long hold replaces the rhythm, and a toggle replaces every hold', () => {
  const held = start({ rhythmHold: true });
  held.p.key('Space', true);
  assert.ok(held.run(10, () => game().mode === 'swim') < 5);
  const toggled = start({ rhythmHold: true, holdMode: 'toggle' });
  toggled.p.key('Space', true);
  toggled.p.key('Space', false);
  toggled.run(10, () => game().mode === 'swim');
  assert.equal(game().mode, 'swim');
  swim(toggled);
  toggled.p.key('KeyE', true);
  toggled.p.key('KeyE', false);
  toggled.run(20, () => game().mode === 'cutscene');
  assert.equal(game().mode, 'cutscene');
});

test('the door falls back when the player lets go', () => {
  const s = start({ rhythmHold: true });
  s.p.key('Space', true);
  s.run(10, () => game().mode === 'swim');
  swim(s);
  s.p.key('KeyE', true);
  s.run(3);
  const { push } = s.p;
  assert.ok(push > 0.2);
  s.p.key('KeyE', false);
  s.run(1);
  assert.ok(s.p.push < push && s.p.push > 0);
});

test('the run into the office can be skipped by holding, not by a short press', () => {
  const s = start();
  set({ mode: 'cutscene' });
  s.p.burst = 0;
  s.p.key('Space', true);
  s.run(0.3);
  s.p.key('Space', false);
  s.run(1);
  assert.equal(s.done(), 0);
  s.p.key('Space', true);
  assert.ok(s.run(5, () => s.done() > 0) < 1.2);
});

test('the swimmer stays inside the stairwell, whatever is pressed', () => {
  const s = start({ rhythmHold: true });
  s.p.key('Space', true);
  s.run(10, () => game().mode === 'swim');
  for (const [key, yaw] of [['KeyA', 0], ['KeyS', 0], ['KeyD', 0], ['KeyW', 2.2], ['KeyS', -1]] as const) {
    s.player.keys.clear();
    s.player.keys.add(key).add('ShiftLeft');
    s.player.yaw = yaw;
    s.run(6, () => game().mode !== 'swim');
    const { x, y } = s.camera.position;
    assert.ok([x, y, s.p.position.x, s.p.position.y].every(Number.isFinite) && Math.abs(x) < 6 && y > -1.5 && y < 2.2, `${key}: ${x} ${y}`);
  }
});

test('with reduced motion the water does not rock the view', () => {
  const rock = (reduceMotion: boolean) => { const s = start({ reduceMotion }); let most = 0; s.run(4, () => { most = Math.max(most, Math.abs(s.camera.rotation.z)); return false; }); return most; };
  assert.ok(rock(false) > 0.05);
  assert.ok(rock(true) < 1e-6);
});
