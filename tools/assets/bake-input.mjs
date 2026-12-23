// Writes a stage for the light baker in Blender: geometry, materials and sky, from the same generator as the models.
// `key` instead of a stage writes the building key for its picture in the case file.
// Usage: node tools/assets/bake-input.mjs <stage|key> <folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { Builder, buildingKey, PROBES, skyRadiance, STAGES, surface } from '../../packages/scene/src/index.ts';
import { FINE, LIGHTMAPS, addLightmap } from './lightmap.mjs';

const [stage, folder] = process.argv.slice(2), { build, outside, around, sun } = stage === 'key' ? { build: buildingKey } : STAGES[stage], out = `${folder}/`;
mkdirSync(out, { recursive: true });
const b = new Builder(), o = new Builder();
// Larger emitters instead of tiny lamps; the other parts and their order stay the same.
b.baking = true;
// Things that can be moved leave no shadow in the light of a room; the game draws them with one.
if (stage !== 'key') b.things = [];
build(b);
outside?.(o);
for (const [name, list] of o.parts) b.parts.set(name, [...(b.parts.get(name) ?? []), ...list]);
if (LIGHTMAPS[stage]) addLightmap(stage, [b.parts]);

// Things of another stage that shade this one. They get no light of their own.
const shade = new Builder();
around?.(shade);

const meshes = [];
for (const [name, g] of [...b.merged(), ...[...shade.merged()].map(([id, g]) => [`around.${id}`, g])]) {
  const s = surface(name.replace('around.', '')), p = g.attributes.position, index = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: p.count }, (_, i) => i);
  // Blender axes: z is up.
  const position = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) position.set([p.getX(i), -p.getZ(i), p.getY(i)], i * 3);
  const write = (kind, data) => writeFileSync(`${out}${name}.${kind}`, data);
  write('position', position);
  write('normal', Float32Array.from({ length: p.count * 3 }, (_, i) => { const v = Math.floor(i / 3), n = g.attributes.normal; return [n.getX(v), -n.getZ(v), n.getY(v)][i % 3]; }));
  write('index', index);
  if (g.attributes.uv1) write('uv', g.attributes.uv1.array);
  if (g.attributes.color) write('color', Float32Array.from(g.attributes.color.array));
  meshes.push({
    name, vertices: p.count, triangles: index.length / 3, lightmap: Boolean(g.attributes.uv1), vertexColor: Boolean(g.attributes.color),
    color: s.c, color2: s.c2 ?? s.c, rough: s.rough, metal: s.metal ?? 0, coat: s.coat ?? 0, glass: s.glass ?? 0, leaf: Boolean(s.leaf), rain: s.rain ?? 0,
    emit: (s.emit ?? [0, 0, 0]).map((v) => v * (s.emitPower ?? 0)), bakeEmit: (s.emit ?? [0, 0, 0]).map((v) => v * (s.bakePower ?? s.emitPower ?? 0)),
  });
}
const W = 1024, H = 512, sky = new Float32Array(W * H * 4);
// Blender's equirectangular mapping: the middle of the picture looks along +x, longitude grows to the left.
if (sun) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const el = ((y + 0.5) / H - 0.5) * Math.PI, az = (0.5 - (x + 0.5) / W) * 2 * Math.PI, c = skyRadiance([Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)], sun);
  sky.set([...c, 1], (y * W + x) * 4);
}
writeFileSync(`${out}sky`, sky);
// Signs that shine, for the reflections only: centre and half axes in Blender axes. Their colour is the mean of the picture.
const GLOW = { exit: [0.12, 0.42, 0.2], lockscreen: [0.06, 0.09, 0.16], tv: [0.02, 0.025, 0.03], sorter: [0.05, 0.07, 0.1], eye: [0.02, 0.025, 0.03], briefing: [0.05, 0.045, 0.04], board: [0.05, 0.05, 0.05], dispatchConsole: [0.03, 0.04, 0.05], studioConsole: [0.03, 0.04, 0.05], dispatchCounter: [0.03, 0.03, 0.03], canteenConsole: [0.05, 0.045, 0.04], canteenBoard: [0.03, 0.03, 0.03] };
const signs = b.labels.filter((l) => GLOW[l.id]).map(({ id, position: [x, y, z], quaternion, size }) => {
  const axis = (v) => { const [a, c, e] = new Vector3(...v).applyQuaternion(new Quaternion(...quaternion)).toArray(); return [a, -e, c]; };
  return { id, at: [x, -z, y], u: axis([size[0] / 2, 0, 0]), v: axis([0, size[1] / 2, 0]), normal: axis([0, 0, 1]), glow: GLOW[id] };
});
writeFileSync(`${out}signs.json`, JSON.stringify(signs, null, 1));
writeFileSync(`${out}scene.json`, JSON.stringify({ stage, size: LIGHTMAPS[stage]?.size.map((v) => v * (FINE.includes(stage) ? 2 : 1)), fine: FINE.includes(stage) ? 2 : 1, sun: sun ?? null, sky: [W, H], probe: PROBES[stage], meshes }, null, 1));
console.log(`${stage}: ${meshes.length} materials, ${meshes.reduce((n, m) => n + m.triangles, 0)} triangles`);
