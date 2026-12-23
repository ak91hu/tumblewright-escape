// What the flood does to the things in its way: chairs fall over, a pot and a vase break. The water of burst.mjs pushes
// the bodies of packages/scene/src/tumble.ts; the game only plays the result, so it is the same on every machine and
// after every loaded save.
// burst.swept.json lists what moves and when, burst.swept.pack holds the places: 7 numbers in 16 bits per frame (millimetres
// and quaternion), each as the difference to the frame before, all high bytes before all low bytes, deflated.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { Builder, buildOffice, FIRE_DOOR, LOOSE, rng, SWEPT, Tumble } from '../../packages/scene/src/index.ts';
import { pieces } from './loose.mjs';

const R = createRequire(new URL('../../apps/web/package.json', import.meta.url))('@dimforge/rapier3d-compat');
const RATE = 240, clean = (v) => Math.round(v * 1000) / 1000;

/** `water(t, x, y)` gives [depth, speed along x, speed along y] in Blender axes. */
export async function sweep(water, strength = 1, seconds = SWEPT.seconds) {
  await R.init();
  const world = new R.World({ x: 0, y: -9.81, z: 0 }), b = new Builder();
  b.things = []; b.hard = [];
  buildOffice(b);
  const broken = Object.fromEntries(Object.keys(LOOSE).filter((k) => LOOSE[k].brittle).map((k) => [k, pieces(k).map((p) => ({ at: p.at.toArray(), hull: p.hull, share: p.share }))])), random = rng(21), t = new Tumble(R, world, broken, random);
  t.most = 90;
  const near = ({ at }, m) => at[0] > -8.4 && -at[2] > FIRE_DOOR.y - 0.4 && -at[2] < 9 + m;
  t.hard(b.hard.filter((h) => near(h, 1) && h.at[1] - Math.hypot(...h.half) < 2.6));
  // The leaf of the fire door has swung open and stands there.
  t.hard([{ at: [FIRE_DOOR.x - FIRE_DOOR.w / 2 - 0.05, 1.05, -FIRE_DOOR.y - FIRE_DOOR.w / 2], turn: [0, 0, 0, 1], half: [0.03, 1.05, FIRE_DOOR.w / 2], m: 'fireDoor' }]);
  const Y = new THREE.Vector3(0, 1, 0), list = b.things.map((thing, i) => (near(thing, 0) ? { i, l: t.add(thing.kind, new THREE.Vector3(...thing.at), new THREE.Quaternion().setFromAxisAngle(Y, thing.yaw), { size: thing.size, paint: thing.paint }) } : undefined)).filter(Boolean);
  let now = 0;
  const p = new THREE.Vector3(), push = new THREE.Vector3();
  const force = (l, h) => {
    const k = LOOSE[l.kind], v = l.body.linvel(), w = new THREE.Vector3().copy(l.body.angvel()), mass = k.mass * l.size ** 3, share = 1 / k.shapes.length;
    for (const s of k.shapes) {
      const [x, y, z] = s.at, half = (s.size[2] / 2) * l.size, wide = Math.max(s.size[0], s.size[1]) * l.size;
      p.set(x, z, -y).multiplyScalar(l.size).applyQuaternion(l.turn).add(l.at);
      const [d, u, q] = water(now, p.x, -p.z), wet = THREE.MathUtils.clamp((d - (p.y - half)) / (2 * half), 0, 1);
      if (d < 0.02 || !wet) continue;
      const arm = p.clone().sub(l.at), own = w.clone().cross(arm).add(v);
      push.set(u - own.x, -own.y * 0.6, -q - own.z);
      const drag = 0.5 * 1000 * 1.15 * strength * wide * 2 * half * wet * push.length();
      // Never more than what brings it to the speed of the water.
      push.multiplyScalar(Math.min(drag * h, mass * share * 0.8));
      push.y += Math.min(0.32 * 1000 * s.size[0] * s.size[1] * s.size[2] * l.size ** 3 * wet, mass * share * 0.8) * 9.81 * h;
      p.y -= half * (1 - wet);
      l.body.applyImpulseAtPoint(push, p, true);
    }
  };
  const tracks = new Map(), pack = (o) => [...o.at.toArray().map((v) => Math.round(v * 1000)), ...o.turn.toArray().map((v) => Math.round(v * 32767))], frames = Math.round(seconds / SWEPT.step), impacts = [];
  for (let f = 0; f <= frames; f++) {
    for (const o of [...t.things, ...t.splinters]) { if (!tracks.has(o)) tracks.set(o, { from: f, rows: [], first: pack(o) }); if (!o.gone) tracks.get(o).rows.push(pack(o)); }
    for (let k = 0; k < RATE * SWEPT.step; k++) {
      // Water wakes what it reaches.
      if (k % 12 === 0) for (const { l } of list) if (!l.gone && l.body.isSleeping() && l.at.y < 0.6 && water(now, l.at.x, -l.at.z)[0] > 0.03) l.body.wakeUp();
      t.step(1 / RATE, force);
      now += 1 / RATE;
      for (const i of t.impacts.splice(0)) if (i.speed > (i.splinter ? 1.6 : 0.8)) impacts.push([clean(now), ...i.at.map(clean), clean(i.speed), i.kind, i.stuff, i.against, clean(i.mass), i.broke ? 1 : 0]);
    }
  }
  const data = [], entry = (o, more) => {
    const { from, rows } = tracks.get(o), changes = rows.map((r, i) => i > 0 && r.some((v, c) => Math.abs(v - rows[i - 1][c]) > (c < 3 ? 0 : 20)));
    const last = Math.max(changes.lastIndexOf(true), 0), start = Math.max(0, changes.indexOf(true) - 1), used = rows.slice(start, last + 1), at = data.length / 7;
    used.forEach((r, i) => r.forEach((v, c) => data.push(i ? v - used[i - 1][c] : v)));
    return { ...more, from: from + start, at, n: used.length, ...(o.gone && { gone: from + rows.length }) };
  };
  const moved = ({ l }) => l.gone || tracks.get(l).rows.some((r) => r.some((v, c) => Math.abs(v - tracks.get(l).first[c]) > (c < 3 ? 8 : 300)));
  const known = new Set(list.map(({ l }) => l)), about = (o) => ({ kind: o.kind, ...(o.size !== 1 && { size: o.size }), ...(o.paint && { paint: o.paint }) });
  const meta = {
    things: list.filter(moved).map(({ i, l }) => entry(l, { i })),
    rests: t.things.filter((l) => !known.has(l)).map((l) => entry(l, about(l))),
    pieces: t.splinters.map((s) => entry(s, { ...about(s), index: s.index })),
    impacts: impacts.sort((a, b) => b[4] - a[4]).slice(0, 160).sort((a, b) => a[0] - b[0]),
  };
  const words = Uint16Array.from(data, (v) => v & 0xffff), bytes = new Uint8Array(words.length * 2);
  words.forEach((v, i) => { bytes[i] = v >> 8; bytes[words.length + i] = v & 255; });
  return { meta, bytes: deflateSync(bytes, { level: 9 }), t, list, tracks };
}

/** Where a wave throws a chair hangs on the last digit of a number, and processors differ there: the bake tries slightly stronger water until the office looks as if a flood has been there. */
export async function writeSwept(folder, water) {
  for (let take = 0; take < 12; take++) {
    const { meta, bytes, list } = await sweep(water, 1 + take * 0.06);
    const fallen = list.filter(({ l }) => !l.gone && /chair|table|flip/i.test(l.kind) && new THREE.Vector3(0, 1, 0).applyQuaternion(l.turn).y < 0.6).map(({ l }) => l.kind), broken = list.filter(({ l }) => l.gone).map(({ l }) => l.kind);
    console.log(`take ${take}: swept away ${meta.things.length} things, fallen ${fallen.join(', ') || 'none'}; broken ${broken.join(', ') || 'none'}; ${meta.pieces.length} pieces, ${meta.impacts.length} sounds, ${(bytes.length / 1024).toFixed(0)} KB`);
    if (!broken.length || fallen.filter((k) => /chair/i.test(k)).length < 2) continue;
    writeFileSync(`${folder}/burst.swept.json`, JSON.stringify(meta));
    writeFileSync(`${folder}/burst.swept.pack`, bytes);
    return;
  }
  throw new Error('The flood leaves the office too tidy.');
}
