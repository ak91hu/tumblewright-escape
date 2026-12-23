import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { SHEET } from '@tumblewright/scene';
import type { Picture } from '../engine/labels';
import { COLUMNS, guessRows, restRows, ROWS } from '../engine/canteen-art';
import { Flaps } from '../engine/flaps';
import { Press } from '../engine/press';
import { Tubes, type Run } from '../engine/tubes';
import { useSettings } from '../settings';

const FRAME = 1 / 60;
const NIGHT: Run[] = Array.from({ length: 12 }, (_, i) => ({ lane: (i % 3) as Run['lane'], ok: i % 5 !== 4 }));
const until = (m: { update(dt: number): boolean }, most = 60) => { let t = 0; while (m.update(FRAME) && t < most) t += FRAME; return t; };
/** Places of all carriers of the first part. */
const places = (tubes: Tubes) => { const mesh = tubes.group.children.find((c) => c instanceof THREE.InstancedMesh)!, m = new THREE.Matrix4(); return Array.from({ length: 12 }, (_, i) => { mesh.getMatrixAt(i, m); return { at: new THREE.Vector3().setFromMatrixPosition(m), seen: m.getMaxScaleOnAxis() > 0.5 }; }); };
beforeEach(() => useSettings.getState().set({ reduceMotion: false }));

test('every carrier leaves once and arrives once, in order, and twelve take less than nine seconds', async () => {
  const tubes = new Tubes([0, 0, 0]), sent: number[] = [], there: [number, boolean][] = [];
  tubes.onSend = (i) => sent.push(i);
  tubes.onArrive = (i, ok) => there.push([i, ok]);
  const run = tubes.play(NIGHT), seconds = until(tubes);
  await run;
  assert.ok(seconds < 9, `${seconds} s`);
  assert.deepEqual(sent, NIGHT.map((_, i) => i));
  assert.deepEqual(there, NIGHT.map(({ ok }, i) => [i, ok]));
  assert.equal(tubes.running, false);
});

test('carriers come to rest beside each other, the refused ones in the tray', async () => {
  const tubes = new Tubes([0, 0, 0]);
  void tubes.play(NIGHT);
  until(tubes);
  const rest = places(tubes);
  assert.ok(rest.every((r) => r.seen));
  rest.forEach((a, i) => rest.slice(i + 1).forEach((b, k) => assert.ok(a.at.distanceTo(b.at) > 0.08, `${i} lies in ${i + 1 + k}`)));
  const back = rest.filter((_, i) => !NIGHT[i].ok), kept = rest.filter((_, i) => NIGHT[i].ok);
  assert.ok(Math.max(...back.flatMap((a) => back.map((b) => a.at.distanceTo(b.at)))) < 0.6, 'the tray is small');
  assert.ok(Math.min(...back.flatMap((a) => kept.map((b) => a.at.distanceTo(b.at)))) > 0.5, 'no refused carrier stays in a station');
  tubes.clear();
  assert.ok(places(tubes).every((r) => !r.seen));
});

test('a run that is stopped or replaced ends its promise, and nothing hangs in the tube', async () => {
  const tubes = new Tubes([0, 0, 0]), first = tubes.play(NIGHT);
  for (let i = 0; i < 60; i++) tubes.update(FRAME);
  const second = tubes.play(NIGHT.slice(0, 2));
  await first;
  for (let i = 0; i < 40; i++) tubes.update(FRAME);
  tubes.stop();
  await second;
  assert.ok(places(tubes).every((r) => !r.seen), 'what was on its way is gone');
  assert.equal(tubes.update(FRAME), false);
});

test('no lamp of the night desk flashes more than twice a second, and less often with reduced motion', () => {
  const most = (reduceMotion: boolean) => {
    useSettings.getState().set({ reduceMotion });
    const tubes = new Tubes([0, 0, 0]), lamps = tubes.group.children.filter((c): c is THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardNodeMaterial> => c instanceof THREE.Mesh && !(c instanceof THREE.InstancedMesh)).slice(3), last = lamps.map(() => ''), changes: number[][] = lamps.map(() => []);
    void tubes.play(NIGHT.map((r, i) => ({ ...r, lane: 0, ok: i % 2 === 0 })));
    let t = 0;
    while (tubes.update(FRAME)) { t += FRAME; lamps.forEach(({ material: m }, i) => { const now = m.emissiveIntensity ? m.emissive.getHexString() : ''; if (now && now !== last[i]) changes[i].push(t); last[i] = now; }); }
    return Math.max(...changes.map((list) => Math.max(0, ...list.map((a) => list.filter((b) => b >= a && b < a + 1).length))));
  };
  assert.ok(most(false) <= 3);
  assert.ok(most(true) <= 1);
});

const press = () => { const sheet = new THREE.Mesh(new THREE.PlaneGeometry(SHEET.w, SHEET.h), new THREE.MeshBasicMaterial()) as unknown as Picture; return { p: new Press([0, 0, 0], sheet), sheet }; };
test('a print takes its time, comes out completely, and turns the head less often with reduced motion', async () => {
  const passes = async (reduceMotion: boolean) => {
    useSettings.getState().set({ reduceMotion });
    const { p, sheet } = press();
    let n = 0;
    p.onPass = () => n++;
    assert.equal(sheet.visible, false);
    const print = p.print(), seconds = until(p), y = sheet.geometry.attributes.position;
    await print;
    assert.ok(seconds > 4 && seconds < 5.2, `${seconds} s`);
    assert.ok(sheet.visible && Math.abs(y.getY(0) - y.getY(2)) > 0.3);
    return n;
  };
  const [usual, calm] = [await passes(false), await passes(true)];
  assert.ok(usual > calm && calm > 0, `${usual} ${calm}`);
});

test('the sheet only ever grows while it prints, and can be taken away in the middle', async () => {
  const { p, sheet } = press(), y = sheet.geometry.attributes.position, long = () => Math.abs(y.getY(0) - y.getY(2));
  const print = p.print();
  for (let last = 0, i = 0; i < 120; i++) { p.update(FRAME); assert.ok(long() >= last - 1e-6); last = long(); }
  p.clear();
  await print;
  assert.deepEqual([sheet.visible, p.running], [false, false]);
  p.finished();
  assert.equal(sheet.visible, true);
});

test('the flaps come to rest on the words of the robot, row by row, and can be stopped', async () => {
  const board = { redraw() {} } as unknown as Picture, flaps = new Flaps([0, 0, 0], board), rows = guessRows('The robot is thinking of', [{ word: 'umbrella stand', sure: 71 }, { word: 'a very long word indeed', sure: 9 }]);
  assert.equal(rows.length, ROWS);
  for (const r of [...rows, ...restRows(['one', 'two'])]) assert.equal(r.length, COLUMNS, `"${r}"`);
  assert.match(rows[1], /^UMBRELLA STAND +71%$/);
  assert.match(rows[2], / 9%$/);
  assert.ok(Flaps.still(1, 0, 0) && !Flaps.still(0.1, 0, 0) && !Flaps.still(1, ROWS - 1, COLUMNS - 1));
  let done = false, t = 0;
  const turn = flaps.turn(rows, 1).then(() => { done = true; });
  while (flaps.running && t < 10) { flaps.update(FRAME); t += FRAME; }
  await turn;
  assert.ok(done && t > 1 && t < 3, `${t} s`);
  const again = flaps.turn(rows, -1);
  flaps.stop();
  await again;
  useSettings.getState().set({ reduceMotion: true });
  await flaps.turn(rows, 0);
  assert.equal(flaps.running, false);
});
