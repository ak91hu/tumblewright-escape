import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Builder } from './builder.ts';
import { FINDS, MODELS, type Find } from './found.ts';
import { LOOSE } from './loose.ts';
import { STAGES } from './stages.ts';
import { extent } from './tumble.ts';

/** Corners of a box on the ground plane, and its lowest and highest point; three.js axes. */
interface Block { name: string; at: THREE.Vector3; x: THREE.Vector3; z: THREE.Vector3; low: number; high: number }
const block = (name: string, at: THREE.Vector3, yaw: number, [w, h, d]: readonly number[], low: number): Block => ({ name, at, x: new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(w / 2), z: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(d / 2), low, high: low + h });
/** How deep two boxes cut into each other over the ground; negative when they are apart. */
const depth = (a: Block, b: Block) => Math.min(...[a.x, a.z, b.x, b.z].map((v) => { const n = v.clone().normalize(), reach = (o: Block) => Math.abs(o.x.dot(n)) + Math.abs(o.z.dot(n)); return reach(a) + reach(b) - Math.abs(a.at.clone().sub(b.at).setY(0).dot(n)); }));
const of = ({ id, model, at: [x, y, z], yaw }: Find) => block(id ?? model, new THREE.Vector3(x, z, -y), yaw, MODELS[model], z);

test('what lies about to be read stands on something and in nothing', () => {
  const wrong: string[] = [];
  for (const stage of new Set(FINDS.map((f) => f.stage))) {
    const b = new Builder(), list = FINDS.filter((f) => f.stage === stage).map(of);
    b.things = [];
    b.hard = [];
    STAGES[stage].build(b);
    const around = b.hard.filter((h) => Math.abs(h.turn[0]) + Math.abs(h.turn[2]) < 1e-3).map((h, i) => block(`hard ${i} ${h.m}`, new THREE.Vector3(...h.at), 2 * Math.atan2(h.turn[1], h.turn[3]), [h.half[0] * 2, h.half[1] * 2, h.half[2] * 2], h.at[1] - h.half[1]));
    const things = b.things.map((t) => { const [w, d, h] = extent(LOOSE[t.kind]).map((v) => v * (t.size ?? 1)); return block(t.kind, new THREE.Vector3(...t.at), t.yaw, [w, h, d], t.at[1]); });
    const floor = { dispatch: -3.3, studio: -6.6, canteen: -9.9 }[stage as string] ?? 0;
    for (const f of list) {
      const under = Math.abs(f.low - floor) < 0.02 || around.some((o) => Math.abs(o.high - f.low) < 0.02 && depth({ ...f, x: f.x.clone().multiplyScalar(0.6), z: f.z.clone().multiplyScalar(0.6) }, o) > 0.6 * Math.min(f.x.length(), f.z.length()));
      if (!under) wrong.push(`${stage}: ${f.name} floats; nearest tops ${around.filter((o) => depth(f, o) > 0).map((o) => `${o.name} ${o.high.toFixed(3)}`).join(', ')}`);
      for (const o of [...around, ...things, ...list]) if (o !== f && depth(f, o) > 0.01 && Math.min(f.high, o.high) - Math.max(f.low, o.low) > 0.015) wrong.push(`${stage}: ${f.name} cuts into ${o.name} at ${o.at.x.toFixed(2)},${(-o.at.z).toFixed(2)} (${o.low.toFixed(2)} to ${o.high.toFixed(2)})`);
    }
  }
  assert.deepEqual(wrong, []);
});
