import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import type { Solid } from '@tumblewright/scene';
import { Pace } from '../engine/pace';
import { Player, upright } from '../game/player';
import { FREE, type Mode } from '../game/store';
import { buttons, Fingers, PAGES } from '../game/touch';
import { presetFor, useSettings } from '../settings';
import { handheld, measure, useDevice } from '../ui/device';

const WIDTH = 844, near = (a: number, b: number) => Math.abs(a - b) < 0.02;
/** A left thumb that lands at (150, 250) and slides by (dx, dy). */
const thumb = (dx: number, dy: number, f = new Fingers()) => { f.down(1, 150, 250, WIDTH, true); f.move(1, 150 + dx, 250 + dy); return f; };

test('the stick rests in its middle, grows with the way of the thumb, and never exceeds a full walk', () => {
  assert.equal(Math.hypot(thumb(4, -5).stick.x, thumb(4, -5).stick.z), 0);
  const push = (d: number) => Math.hypot(thumb(0, -d).stick.x, thumb(0, -d).stick.z);
  assert.ok(push(12) > 0 && push(12) < push(25) && push(25) < push(40));
  assert.ok(near(push(40), 1) && near(push(54), 1) && near(push(300), 1));
  const { x, z } = thumb(30, -30).stick;
  assert.ok(x > 0 && z < 0 && near(x, -z), 'to the right and ahead');
});

test('at the edge walking turns into running, and back again', () => {
  const f = thumb(0, -50);
  assert.equal(f.stick.run, false);
  f.move(1, 150, 190);
  assert.equal(f.stick.run, true);
  f.move(1, 150, 202);
  assert.equal(f.stick.run, true, 'a little less does not make the player stumble');
  f.move(1, 150, 220);
  assert.equal(f.stick.run, false);
  const g = new Fingers();
  g.latch = true;
  thumb(0, -60, g).move(1, 150, 235);
  assert.equal(g.stick.run, true, 'with "Press once" the player goes on running');
  g.up(1);
  assert.deepEqual(g.stick, { x: 0, z: 0, run: false });
});

test('the base follows a thumb that slides away, so turning back works at once', () => {
  const f = thumb(0, -200);
  assert.ok(near(f.base!.y - f.base!.thumb.y, 58));
  f.move(1, 150, 108);
  f.move(1, 150, 150);
  assert.ok(f.stick.z > 0, 'back');
});

test('one thumb walks while the other one looks around', () => {
  const f = thumb(0, -40);
  f.down(2, 700, 200, WIDTH, true);
  assert.deepEqual(f.move(2, 712, 195), { dx: 12, dy: -5, apart: 0 });
  assert.equal(f.move(1, 160, 210), undefined, 'the stick does not turn the head');
  assert.ok(f.stick.z < 0);
  f.up(2);
  assert.ok(f.stick.z < 0, 'the player goes on');
  assert.equal(f.move(2, 720, 195), undefined, 'a lifted finger does nothing');
});

test('a second finger on the left looks around, and where nobody walks the left side does so too', () => {
  const f = thumb(0, -40);
  f.down(2, 300, 100, WIDTH, true);
  assert.deepEqual(f.move(2, 310, 100), { dx: 10, dy: 0, apart: 0 });
  const g = new Fingers();
  g.down(1, 100, 100, WIDTH, false);
  assert.deepEqual(g.move(1, 90, 100), { dx: -10, dy: 0, apart: 0 });
  assert.equal(g.base, undefined);
});

test('two fingers zoom, and do not drag at the same time', () => {
  const f = new Fingers();
  f.down(1, 300, 200, WIDTH, false);
  f.down(2, 500, 200, WIDTH, false);
  assert.deepEqual(f.move(2, 530, 200), { dx: 0, dy: 0, apart: 30 });
  assert.deepEqual(f.move(1, 320, 200), { dx: 0, dy: 0, apart: -20 });
  f.up(2);
  assert.deepEqual(f.move(1, 325, 200), { dx: 5, dy: 0, apart: 0 });
});

test('a tap is short and stays where it is', () => {
  const f = new Fingers();
  f.down(1, 700, 200, WIDTH, true);
  assert.equal(f.up(1), true);
  f.down(1, 700, 200, WIDTH, true);
  f.move(1, 730, 200);
  assert.equal(f.up(1), false);
  assert.equal(f.up(7), false, 'an unknown finger');
});

const now = (mode: Mode, more = {}) => buttons({ mode, guide: false, replay: false, locked: false, holds: false, ...more }).map((b) => b.code);
test('only buttons that work at the moment are shown', () => {
  assert.deepEqual(now('walk'), ['Tab', 'KeyH', 'Escape']);
  assert.deepEqual(now('walk', { guide: true, replay: true }), ['Tab', 'KeyH', 'Escape', 'KeyF', 'KeyV']);
  assert.deepEqual(now('float', { guide: true }), ['Tab', 'KeyH', 'Escape', 'Space']);
  assert.deepEqual(now('swim'), ['Tab', 'KeyH', 'Escape']);
  assert.deepEqual(now('push'), ['Tab', 'KeyH', 'Escape', 'Space']);
  assert.deepEqual(now('seat', { locked: true }), ['Escape', 'KeyQ']);
  assert.deepEqual(now('seat'), ['Escape']);
  assert.deepEqual(now('zoom'), ['KeyQ']);
  assert.deepEqual(now('watch'), ['Escape']);
  for (const mode of FREE) assert.ok(now(mode).includes('Escape'), `${mode} can be paused`);
  for (const mode of PAGES) assert.equal(buttons({ mode, guide: false, replay: false, locked: false, holds: false })[0].place, 'back', `${mode} can be left`);
});

const FLOOR: Solid = { center: [0, -0.5, 0], half: [30, 0.5, 30], yaw: 0 };
const FRAME = 1 / 60;
beforeEach(() => useSettings.getState().set({ sway: 1, reduceMotion: false, fov: 70, sensitivity: 1, invertY: false }));
test('the player walks as fast as the stick is pushed, and as with the keys when it is pushed fully', async () => {
  await Player.ready();
  const speed = (f: (p: Player) => void) => { const p = new Player(); p.addStage('hall', [FLOOR], []); p.enter('hall', new THREE.Vector3(), 0); f(p); for (let i = 0; i < 90; i++) p.update(FRAME, true); return p.moving; };
  const key = speed((p) => p.keys.add('KeyW')), full = speed((p) => { p.stick = { x: 0, z: -1, run: false }; }), half = speed((p) => { p.stick = { x: 0, z: -0.5, run: false }; });
  assert.ok(near(key, full), `${key} ${full}`);
  assert.ok(half > key * 0.4 && half < key * 0.6, `${half} of ${key}`);
  assert.ok(near(speed((p) => { p.stick = { x: 0, z: -1, run: true }; }), speed((p) => { p.keys.add('KeyW'); p.keys.add('ShiftLeft'); })));
  assert.ok(near(speed((p) => { p.keys.add('KeyW'); p.stick = { x: 0, z: -1, run: false }; }), key), 'both together are no trick');
});

test('a mouse finds everything as before', () => {
  assert.equal(handheld, false);
  assert.equal(useDevice.getState().touch, false);
  for (const [w, h] of [[640, 360], [844, 390], [1280, 720]]) assert.equal(measure(w, h).small, false, 'a small window alone is no phone');
  assert.equal(upright(1.2, 16 / 9), upright(1.2, 1.2));
});

test('phones get the small layout, large tablets do not, and an upright phone sees more of the height', () => {
  assert.deepEqual(measure(844, 390, true), { small: true, upright: false });
  assert.deepEqual(measure(390, 844, true), { small: true, upright: true });
  assert.equal(measure(1366, 1024, true).small, false);
  assert.ok(upright(1.2, 0.46) > upright(1.2, 1.78) + 20 && upright(1.2, 0.46) < 110);
});

test('phones start with Lite, computers as before', () => {
  for (const name of ['Adreno (TM) 740', 'Mali-G715', 'Apple GPU', 'PowerVR Rogue GE8320', 'NVIDIA GeForce RTX 4090']) assert.equal(presetFor(name, true), 'lite', name);
  assert.equal(presetFor('ANGLE (Intel, Intel(R) UHD Graphics 620)', false), 'lite');
  assert.equal(presetFor('Mali-G610', false), 'lite');
  assert.equal(presetFor('NVIDIA GeForce RTX 3060', false), 'high');
  assert.equal(presetFor('Apple M2 Pro', false), 'high');
  assert.equal(presetFor('Apple M1', false), 'standard');
});

/** Runs a machine whose frame time depends on the resolution, and returns the scale at the end. */
const settle = (p: Pace, ms: (scale: number) => number, seconds = 90) => { for (let t = 0; t < seconds; ) { const dt = ms(p.scale) / 1000; p.add(dt); t += dt; } return p.scale; };
test('the resolution of a phone follows its speed', () => {
  const fresh = () => new Pace(0.55, 1, true);
  assert.equal(fresh().scale, 0.85);
  assert.ok(near(settle(fresh(), () => 16.7), 1), 'fast enough: sharp');
  assert.ok(near(settle(fresh(), (s) => 60 * s * s), 0.55), 'far too slow: the least');
  assert.ok(settle(fresh(), () => 33.3) >= 0.8, 'a screen at 30 Hz: fewer pixels would not help');
});

test('a phone does not swing between sharp and slow for ever', () => {
  const p = new Pace(0.55, 1, true), ms = (s: number) => (s > 0.9 ? 25 : 16.7);
  settle(p, ms, 30);
  let changes = 0, last = p.scale;
  for (let t = 0; t < 120; ) { const dt = ms(p.scale) / 1000; p.add(dt); t += dt; if (p.scale !== last) { changes++; last = p.scale; } }
  assert.ok(changes <= 3, `${changes} changes in two minutes`);
});

test('a computer keeps its own rule', () => {
  assert.equal(new Pace(0.6, 0.78).scale, 0.78);
  assert.ok(near(settle(new Pace(0.6, 0.78), () => 30), 0.6));
  const p = new Pace(0.6, 1);
  for (let i = 0; i < 45; i++) p.add(0.018);
  assert.equal(p.scale, 1);
});

test('a computer that drowns gets the least at once, and a fast one more than its own pixels', () => {
  const p = new Pace(0.78, 1.2);
  assert.equal(p.scale, 1);
  p.add(0.9);
  p.add(0.016);
  assert.equal(p.scale, 1, 'one hitch while loading changes nothing');
  for (let i = 0; i < 4; i++) p.add(0.9);
  assert.equal(p.scale, 0.78, 'one frame a second, again and again, does');
  assert.ok(near(settle(new Pace(0.78, 1.2), (s) => 120 * s * s, 6), 0.78), 'eight frames a second: a few seconds are enough');
  assert.ok(near(settle(new Pace(0.78, 1.2), () => 16.7), 1.2), 'a screen at 60 Hz that is kept up with');
  const edge = new Pace(0.78, 1.2), ms = (s: number) => (s > 1.1 ? 25 : 16.7);
  settle(edge, ms, 40);
  let changes = 0, last = edge.scale;
  for (let t = 0; t < 120; ) { const dt = ms(edge.scale) / 1000; edge.add(dt); t += dt; if (edge.scale !== last) { changes++; last = edge.scale; } }
  assert.ok(changes <= 3, `${changes} changes in two minutes`);
});
