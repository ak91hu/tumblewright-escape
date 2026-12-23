// Writes the static geometry of every stage as a binary glTF: cut into cells, with three levels of detail, compressed
// with Meshopt. Colliders, labels and anchors travel along as extras.
// The finest level lies in a file of its own, <name>.fine.glb, which Lite never loads.
// `desk` is the office as seen from one chair, `robot` the same around Meeting 2, for the pages that never leave it.
// Usage: node tools/assets/models.mjs [name...]   -> assets-cache/<name>.glb
import { mkdirSync, writeFileSync } from 'node:fs';
import { Accessor, Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder, STAGES } from '../../packages/scene/src/index.ts';
import { addLightmap, LIGHTMAPS } from './lightmap.mjs';

const OUT = new URL('../../assets-cache/', import.meta.url);
/** Edge of a cell in metres. Only materials with many triangles are cut; the others stay one draw call. */
const CELL = { office: 20, stairs: 1000, sorting: 1000, suite: 1000, dispatch: 1000, studio: 1000, canteen: 1000, street: 30 }, HEAVY = 4000;
/** Leaf cards and weeds: vertices and indices of one plant, size of the remaining ones per level. */
const PLANTS = { leaves: { vertices: 4, indices: 6, every: [1, 2, 4], grow: [1, 1.35, 1.8], far: [16, 42] }, weeds: { vertices: 6, indices: 12, every: [1, 2, 5], grow: [1, 1, 1.4], far: [9, 24] } };
/** The trees behind the windows are finer near by; Lite still draws as many cards as ever. */
const BEHIND_GLASS = { ...PLANTS, leaves: { ...PLANTS.leaves, every: [1, 4, 8], grow: [1, 1.75, 2.35] } };
/** Metres between the edge of a cell and the camera at which the next level takes over. */
const FAR = [6, 17];
/** Positions in 16 bits, 12 of them for plants. Not used on faces that lie on each other: 16 bits over a cell are exact to a fraction of a millimetre, floats are exact. */
const QUANTIZED = new Set(['leaves', 'weeds', 'bark', 'blades', 'rubble', 'rust', 'gutted', 'railSteel', 'burnt', 'jersey', 'sandbag']);

/** Where the eye can be, in Blender axes. What stays farther away than a level reaches is written without that level. */
const REACH = { street: { min: [-6, -29], max: [13.6, 17] } };
/** Drops the levels that nobody can come near enough to see. */
function reachable({ levels, far }, reach) {
  if (!reach || !far.length) return { levels, far };
  levels[0].computeBoundingSphere();
  const c = centreOf(levels[0]), { radius } = levels[0].boundingSphere, gap = (v, lo, hi) => Math.max(lo - v, 0, v - hi);
  const near = Math.hypot(gap(c.x, reach.min[0], reach.max[0]), gap(-c.z, reach.min[1], reach.max[1])), skip = far.filter((d) => near > d + radius).length;
  return { levels: levels.slice(skip), far: far.slice(skip), from: skip };
}

/** Rounded numbers compress far better. The grid is the same everywhere, so faces that touch still do. */
const GRID = 8192, snap = (v) => Math.round(v * GRID) / GRID;
/** Models for one fixed place: the stage, the anchor of the eye, and the metres up to which each level is kept. `ahead`: the eye always looks north, so trees beside and behind it are left out. */
const VIEWS = { desk: { stage: 'office', eye: 'seat', upTo: [1.3, 2.4], ahead: true }, robot: { stage: 'office', eye: 'tv', upTo: [7, 12], lightmap: true } };
const centreOf = (g) => { g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); return c.set(snap(c.x), snap(c.y), snap(c.z)); };
const trianglesOf = (g) => (g.index?.count ?? g.attributes.position.count) / 3;

/** Cuts a mesh of plants into one geometry per cell. Of `every[level]` plants one remains and grows in return. */
function plants(g, { vertices, indices, grow, every }, level, size) {
  const cells = new Map(), n = g.attributes.position.count / vertices, p = g.attributes.position, mean = new THREE.Vector3();
  for (let i = 0; i < n; i += 1) {
    mean.set(0, 0, 0);
    for (let v = 0; v < vertices; v++) { mean.x += p.getX(i * vertices + v) / vertices; mean.z += p.getZ(i * vertices + v) / vertices; }
    const key = `${Math.floor(mean.x / size)},${Math.floor(mean.z / size)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  }
  for (const [key, all] of cells) {
    const kept = all.filter((_, i) => i % every[level] === 0), out = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) {
      const k = a.itemSize, step = vertices * k, to = new Float32Array(kept.length * step);
      kept.forEach((plant, i) => to.set(a.array.subarray(plant * step, (plant + 1) * step), i * step));
      if (name === 'position' && grow[level] !== 1) for (let i = 0; i < kept.length; i++) for (let c = 0; c < 3; c++) {
        let m = 0;
        for (let v = 0; v < vertices; v++) m += to[i * step + v * 3 + c] / vertices;
        for (let v = 0; v < vertices; v++) to[i * step + v * 3 + c] = m + (to[i * step + v * 3 + c] - m) * grow[level];
      }
      out.setAttribute(name, new THREE.BufferAttribute(to, k));
    }
    const first = g.index.getX(0);
    out.setIndex(Array.from({ length: kept.length * indices }, (_, j) => g.index.getX(j % indices) - first + Math.floor(j / indices) * vertices));
    cells.set(key, out);
  }
  return cells;
}

/** Triangles below which a cell is not worth a draw call of its own. */
const SPARSE = 260;

/** All parts of one material, as cells with up to three levels: [{ levels: [geometry], far: [metres] }]. */
function chunks(name, lists, size, kinds) {
  const plant = kinds[name], total = lists[0].reduce((n, g) => n + trianglesOf(g), 0), cut = total > HEAVY ? size : 1e6, cells = new Map();
  if (plant) {
    const all = mergeGeometries(lists[0]);
    const levels = [0, 1, 2].map((level) => plants(all, plant, level, cut));
    for (const key of levels[0].keys()) cells.set(key, levels.map((l) => l.get(key)));
    return [...cells.values()].map((levels) => ({ levels, far: plant.far }));
  }
  lists[0].forEach((g, i) => {
    const c = centreOf(g), key = `${Math.floor(c.x / cut)},${Math.floor(c.z / cut)}`;
    if (!cells.has(key)) cells.set(key, [[], [], []]);
    lists.forEach((list, level) => { if (!level || !g.userData.trim) cells.get(key)[level].push(list[i]); });
  });
  // A cell with next to nothing in it joins its neighbour: a draw call costs more than its few triangles.
  const sphere = (list) => { const box = new THREE.Box3(); for (const g of list) { g.computeBoundingBox(); box.union(g.boundingBox); } return box.getBoundingSphere(new THREE.Sphere()); };
  for (const [key, parts] of cells) {
    if (!parts[1].length || parts[1].reduce((n, g) => n + trianglesOf(g), 0) > SPARSE) continue;
    const near = [...cells].filter(([k, p]) => k !== key && p[1].length).map(([, p]) => ({ p, r: sphere([...p[0], ...parts[0]]).radius })).sort((a, b) => a.r - b.r)[0];
    if (!near || near.r > size) continue;
    near.p.forEach((list, level) => list.push(...parts[level]));
    cells.delete(key);
  }
  return [...cells.values()].map((parts) => {
    const trim = !parts[1].length, levels = parts.map((list, level) => mergeGeometries(list.length ? list : [parts[level - 1][0] ?? parts[0][0]])), n = levels.map(trianglesOf);
    // A level that saves little, or a chunk that surrounds the player, is not worth a second copy.
    const radius = (levels[0].computeBoundingSphere(), levels[0].boundingSphere.radius);
    if (radius > size * 1.2 || n[1] > n[0] * 0.75) return { levels: [levels[0]], far: [], trim };
    return n[2] > n[1] * 0.75 ? { levels: levels.slice(0, 2), far: FAR.slice(0, 1), trim } : { levels, far: FAR, trim };
  });
}

/** One geometry of a material, in which every part has the level that its distance from the eye asks for. */
function seen(name, lists, eye, { upTo, ahead }) {
  const pick = (g) => { g.computeBoundingSphere(); const d = eye.distanceTo(g.boundingSphere.center) - g.boundingSphere.radius; return d < upTo[0] ? 0 : d < upTo[1] ? 1 : 2; };
  const inView = (g) => { g.computeBoundingSphere(); return !ahead || g.boundingSphere.center.z < eye.z - 4; };
  // What would fill less than a handful of pixels is left out.
  const counts = (g) => { const l = pick(g); return !l || (!g.userData.trim && g.boundingSphere.radius > (ahead ? 0.01 : 0.006) * eye.distanceTo(g.boundingSphere.center)); };
  if (!PLANTS[name]) { const kept = lists[0].flatMap((g, i) => ((name !== 'bark' || inView(g)) && counts(g) ? [lists[pick(g)][i]] : [])); return kept.length ? [{ levels: [mergeGeometries(kept)], far: [] }] : []; }
  const all = mergeGeometries(lists[0]), levels = [0, 1, 2].map((level) => plants(all, BEHIND_GLASS[name], level, 10));
  return [{ levels: [mergeGeometries([...levels[0]].filter(([, g]) => inView(g)).map(([key, g]) => levels[pick(g)].get(key)))], far: [] }];
}

/** Nothing but mugs, keys, paper and the like: no part is larger than 40 cm. Joints and seals that only show from close by do not count. */
const small = (list) => list.filter((g) => !g.userData.trim).every((g) => { g.computeBoundingSphere(); return g.boundingSphere.radius < 0.2; });

/** Orders vertices and triangles for the compressor and the vertex cache. */
function ordered(g) {
  const source = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);
  const [remap, unique] = MeshoptEncoder.reorderMesh(source, true, true), attributes = {};
  for (const [name, a] of Object.entries(g.attributes)) {
    const to = new Float32Array(unique * a.itemSize);
    for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) for (let k = 0; k < a.itemSize; k++) to[remap[i] * a.itemSize + k] = a.array[i * a.itemSize + k];
    attributes[name] = to;
  }
  return { attributes, index: unique > 65535 ? source : Uint16Array.from(source) };
}

await MeshoptEncoder.ready;
mkdirSync(OUT, { recursive: true });
for (const file of process.argv.length > 2 ? process.argv.slice(2) : [...Object.keys(STAGES), ...Object.keys(VIEWS)]) {
  const view = VIEWS[file], stage = view?.stage ?? file, t = performance.now(), levels = [0, 1, 2].map((detail) => {
    const b = new Builder(), o = new Builder();
    b.detail = o.detail = detail;
    STAGES[stage].build(b);
    STAGES[stage].outside?.(o);
    // The pages that never leave one place draw what is outside together with their room.
    if (view) for (const [m, list] of o.parts) b.parts.set(m, [...(b.parts.get(m) ?? []), ...list]);
    return Object.assign(b, { outside: view ? new Map() : o.parts });
  });
  // The desk is lit by the probes alone.
  if (LIGHTMAPS[stage] && (!view || view.lightmap)) addLightmap(stage, levels.map((l) => l.parts));
  const open = () => {
    const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(stage);
    doc.createExtension(KHRMeshQuantization).setRequired(true);
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    return { doc, scene, accessor: (array, type, normalized = false) => doc.createAccessor().setArray(array).setType(type).setNormalized(normalized).setBuffer(buffer) };
  };
  const base = open(), fine = open(), { doc, scene } = base, [b] = levels, count = [0, 0, 0];
  const cut = (name, lists) => (view ? seen(name, lists, new THREE.Vector3(...b.anchors[view.eye]), view) : chunks(name, lists, CELL[stage], stage === 'office' ? BEHIND_GLASS : PLANTS).map((c) => ({ ...reachable(c, REACH[stage]), trim: c.trim })));
  let meshes = 0;
  for (const side of ['parts', 'outside']) for (const name of b[side].keys()) { const tiny = small(b[side].get(name)); for (const [cell, chunk] of cut(name, levels.map((l) => l[side].get(name))).entries()) {
    const centre = centreOf(chunk.levels[0]), node = doc.createNode(`${name}.${cell}`).setTranslation(centre.toArray());
    chunk.levels[0].computeBoundingSphere();
    const { radius } = chunk.levels[0].boundingSphere;
    node.setExtras({ material: name, small: tiny, ...(!view && !chunk.from && chunk.levels.length > 1 && { fine: true }), far: chunk.far.map((d) => +(d + radius).toFixed(2)), ...(chunk.from && { from: chunk.from }), ...(chunk.trim && { trim: true }), ...(side === 'outside' && { outside: true }) });
    chunk.levels.forEach((g, level) => {
      const apart = !level && node.getExtras().fine, { doc, accessor } = apart ? fine : base;
      g.translate(-centre.x, -centre.y, -centre.z);
      const { attributes: a, index } = ordered(g), primitive = doc.createPrimitive(), part = doc.createNode(`${name}.${cell}.${level}`).setExtras({ level, ...(apart && { at: scene.listChildren().length }) });
      if (QUANTIZED.has(name)) {
        const scale = a.position.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        part.setScale([scale, scale, scale]);
        primitive.setAttribute('POSITION', accessor(Int16Array.from(a.position, (v) => (PLANTS[name] ? Math.round((v / scale) * 2047) * 16 : Math.round((v / scale) * 32767))), Accessor.Type.VEC3, true));
      } else primitive.setAttribute('POSITION', accessor(a.position.map(snap), Accessor.Type.VEC3));
      primitive.setAttribute('NORMAL', accessor(Int8Array.from(a.normal, (v) => (PLANTS[name] ? Math.round(v * 15) * 8 : Math.round(v * 127))), Accessor.Type.VEC3, true)).setAttribute('TEXCOORD_0', PLANTS[name] ? accessor(Int16Array.from(a.uv, (v) => Math.round(v * 32767)), Accessor.Type.VEC2, true) : accessor(a.uv.map(snap), Accessor.Type.VEC2));
      // The colours are linear and dark: 16 bits, or for the many plants 8 bits of the square root, which their materials undo.
      if (a.color && PLANTS[name]) primitive.setAttribute('COLOR_0', accessor(Uint8Array.from(a.color, (v) => Math.round(Math.sqrt(Math.min(1, v)) * 255)), Accessor.Type.VEC3, true));
      else if (a.color) primitive.setAttribute('COLOR_0', accessor(Uint16Array.from(a.color, (v) => Math.round(Math.min(1, v) * 65535)), Accessor.Type.VEC3, true));
      if (a.uv1) primitive.setAttribute('TEXCOORD_1', accessor(Uint16Array.from(a.uv1, (v) => Math.round(v * 65535)), Accessor.Type.VEC2, true));
      primitive.setIndices(accessor(index, Accessor.Type.SCALAR));
      (apart ? fine.scene : node).addChild(part.setMesh(doc.createMesh().addPrimitive(primitive)));
      count[level] += index.length / 3;
      meshes++;
    });
    scene.addChild(node);
  } }
  scene.setExtras({ solids: b.solids, labels: b.labels, anchors: b.anchors });
  const write = async (name, { doc }) => { const bytes = await new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).writeBinary(doc); writeFileSync(new URL(name, OUT), bytes); return (bytes.length / 1e6).toFixed(2); };
  const size = [await write(`${file}.glb`, base), ...(view ? [] : [await write(`${file}.fine.glb`, fine)])];
  console.log(`${file}: ${size.join(' + ')} MB, ${scene.listChildren().length} chunks, ${meshes} meshes, triangles per level ${count.join(' / ')}, ${((performance.now() - t) / 1000).toFixed(1)} s`);
}
