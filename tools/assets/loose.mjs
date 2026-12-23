// Writes everything that can be moved and broken (packages/scene/src/loose.ts) as assets-cache/loose.glb: two levels of
// detail of every kind, and the pieces it breaks into.
// Usage: node tools/assets/loose.mjs
import { mkdirSync } from 'node:fs';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder, LOOSE, rng } from '../../packages/scene/src/index.ts';
import { Accessor, open, ordered, OUT, write } from './glb.mjs';
import { hull, shatter } from './shatter.mjs';

/** What a kind consists of at a level: one geometry per material. */
export function whole(kind, detail) {
  const b = new Builder(3), out = new Map();
  b.detail = detail;
  LOOSE[kind].build(b);
  for (const [m, list] of b.parts) { const used = detail ? list.filter((g) => !g.userData.trim) : list; if (used.length) out.set(m, mergeGeometries(used)); }
  return out;
}
export function pieces(kind) {
  const { brittle, shards } = LOOSE[kind];
  if (!brittle) return [];
  const [m] = brittle, r = rng(kind.length * 31 + 5);
  let g = whole(kind, 1).get(m);
  // A pane is a single face: its pieces are thin plates.
  if (m === 'screenOff') { g = new THREE.BoxGeometry(0.598, 0.337, 0.0022); g.translate(0, 1.063 - 0.749, 0.0148); }
  return shatter(g, shards, r).map((p) => ({ ...p, material: m, hull: hull(p.geometry) }));
}

if (process.argv[1]?.endsWith('loose.mjs')) {
  mkdirSync(OUT, { recursive: true });
  const file = open('loose'), { doc, scene, accessor } = file, table = {};
  const put = (name, g) => {
    const { attributes: a, index } = ordered(g), primitive = doc.createPrimitive(), snap = (v) => Math.round(v * 16384) / 16384;
    primitive.setAttribute('POSITION', accessor(a.position.map(snap), Accessor.Type.VEC3)).setAttribute('NORMAL', accessor(Int8Array.from(a.normal, (v) => Math.round(v * 127)), Accessor.Type.VEC3, true)).setAttribute('TEXCOORD_0', accessor(a.uv.map(snap), Accessor.Type.VEC2));
    if (a.color) primitive.setAttribute('COLOR_0', accessor(Uint16Array.from(a.color, (v) => Math.round(Math.min(1, v) * 65535)), Accessor.Type.VEC3, true));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh().addPrimitive(primitive.setIndices(accessor(index, Accessor.Type.SCALAR)))));
    return index.length / 3;
  };
  let all = 0;
  for (const kind of Object.keys(LOOSE)) {
    const n = [0, 1].map((level) => [...whole(kind, level)].reduce((sum, [m, g]) => sum + put(`${kind}/${level}/${m}`, g), 0)), parts = pieces(kind);
    const broken = parts.reduce((sum, p, i) => sum + put(`${kind}/piece/${i}/${p.material}`, p.geometry), 0);
    if (parts.length) table[kind] = parts.map((p) => ({ at: p.at.toArray().map((v) => +v.toFixed(5)), hull: p.hull, share: +p.share.toFixed(3) }));
    all += n[0] + n[1] + broken;
    console.log(kind.padEnd(14), n.join(' / '), parts.length ? `${parts.length} pieces, ${broken}` : '');
  }
  scene.setExtras({ pieces: table });
  console.log(`loose: ${await write('loose.glb', file)} MB, ${all} triangles`);
}
