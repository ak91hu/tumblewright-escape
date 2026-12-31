// Turns scanned things of Poly Haven (CC0, https://polyhaven.com) into one light file: node tools/assets/props.mjs [pictures folder]
// Writes assets-cache/props.glb with one node per thing of packages/scene/src/found.ts, and with a folder also the three
// pictures that all of them share. Every material has a tile of its own there. Needs ffmpeg for the pictures.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';
import { MODELS } from '../../packages/scene/src/found.ts';
import { Accessor, open, ordered, write } from './glb.mjs';

/** Where a model comes from. `only` keeps the nodes whose name matches, */
const SOURCES = {
  flashlight: { from: 'vintage_flashlight' }, binder: { from: 'binder_notebook', only: /closed/ }, clipboard: { from: 'clipboard' }, cleaner: { from: 'multi_cleaner_bottle' }, toolbox: { from: 'metal_toolbox' }, box: { from: 'cardboard_box_01' },
  clock: { from: 'alarm_clock_01' }, medical: { from: 'medical_box' }, notes: { from: 'office_notepads', only: /note_stack/ }, pad: { from: 'office_notepads', only: /yellow_pad/ }, thermos: { from: 'plastic_thermos' }, bag: { from: 'trashbag' },
  sign: { from: 'WetFloorSign_01' }, bucket: { from: 'wooden_bucket_01' }, dustpan: { from: 'dustpan' }, spray: { from: 'all_purpose_cleaner' },
};
const TRIANGLES = 2600, GRID = 4, TILE = 512, EDGE = 6, folder = process.argv[2], source = mkdtempSync(join(tmpdir(), 'props-'));
const load = async (path) => { const r = await fetch(path, { headers: { 'user-agent': 'escape-room-assets/1.0' } }); if (!r.ok) throw new Error(`${path}: ${r.status}`); return Buffer.from(await r.arrayBuffer()); };
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** Opaque materials with their pictures; each gets one tile. */
const tiles = new Map(), files = new Map(), wrong = [];
async function read(id) {
  const { gltf: { '1k': { gltf } } } = JSON.parse(await load(`https://api.polyhaven.com/files/${id}`)), json = JSON.parse(await load(gltf.url)), address = (uri) => gltf.include[decodeURI(uri)].url, bin = await load(address(json.buffers[0].uri));
  const values = (i) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = TYPES[a.componentType], n = SIZES[a.type], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = (v.byteStride ?? n * T.BYTES_PER_ELEMENT) / T.BYTES_PER_ELEMENT, all = new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + (a.count - 1) * stride * T.BYTES_PER_ELEMENT + n * T.BYTES_PER_ELEMENT)); return Float64Array.from({ length: a.count * n }, (_, k) => all[Math.floor(k / n) * stride + (k % n)]); };
  return { json, values, address };
}
const doc = open('props'), { scene, accessor } = doc;
await MeshoptSimplifier.ready;
await Promise.all([...new Set(Object.values(SOURCES).map((s) => s.from))].map(async (id) => files.set(id, await read(id))));
for (const [name, { from, only }] of Object.entries(SOURCES)) {
  const { json, values, address } = files.get(from), position = [], normal = [], uv = [], index = [], matrices = new Map();
  const place = (i, parent) => { const n = json.nodes[i], m = n.matrix ? new THREE.Matrix4().fromArray(n.matrix) : new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1]))); m.premultiply(parent); matrices.set(i, m); for (const c of n.children ?? []) place(c, m); };
  for (const i of json.scenes[json.scene ?? 0].nodes) place(i, new THREE.Matrix4());
  for (const [i, m] of matrices) {
    const node = json.nodes[i];
    if (node.mesh === undefined || (only && !only.test(node.name))) continue;
    for (const p of json.meshes[node.mesh].primitives) {
      const look = json.materials[p.material];
      // Panes are left out: behind each of them lies a surface that shows more.
      if (look.alphaMode === 'BLEND' || look.extensions?.KHR_materials_transmission || /glass/i.test(look.name)) continue;
      const pictures = ['baseColorTexture', 'metallicRoughnessTexture'].map((k) => look.pbrMetallicRoughness[k]).concat(look.normalTexture).map((t) => t && address(json.images[json.textures[t.index].source].uri)), key = `${from}/${pictures.join()}`;
      if (!tiles.has(key)) tiles.set(key, { n: tiles.size, from, pictures });
      const { n } = tiles.get(key), P = values(p.attributes.POSITION), N = values(p.attributes.NORMAL), T = values(p.attributes.TEXCOORD_0), turn = new THREE.Matrix3().getNormalMatrix(m), first = position.length / 3, v = new THREE.Vector3();
      for (let k = 0; k < P.length; k += 3) { position.push(...v.set(P[k], P[k + 1], P[k + 2]).applyMatrix4(m)); normal.push(...v.set(N[k], N[k + 1], N[k + 2]).applyMatrix3(turn).normalize()); }
      for (let k = 0; k < T.length; k++) {
        if (T[k] < -0.01 || T[k] > 1.01) wrong.push(`${name}: a picture that repeats (${T[k].toFixed(2)})`);
        const inner = (EDGE + Math.min(1, Math.max(0, T[k])) * (TILE - 2 * EDGE)) / TILE;
        uv.push(((k % 2 ? Math.floor(n / GRID) : n % GRID) + inner) / GRID);
      }
      for (const c of values(p.indices)) index.push(first + c);
    }
  }
  const P = Float32Array.from(position), box = new THREE.Box3().setFromArray(P), size = box.getSize(new THREE.Vector3()).toArray(), middle = box.getCenter(new THREE.Vector3());
  for (let k = 0; k < P.length; k += 3) { P[k] -= middle.x; P[k + 1] -= box.min.y; P[k + 2] -= middle.z; }
  if (size.some((s, k) => Math.abs(s - MODELS[name][k]) > 0.012)) wrong.push(`${name} measures ${size.map((s) => s.toFixed(3))}, not ${MODELS[name]}`);
  const N = Float32Array.from(normal), U = Float32Array.from(uv), attributes = new Float32Array((P.length / 3) * 5);
  for (let k = 0; k < P.length / 3; k++) attributes.set([N[k * 3], N[k * 3 + 1], N[k * 3 + 2], U[k * 2] * GRID, U[k * 2 + 1] * GRID], k * 5);
  const all = Uint32Array.from(index), [few, error] = all.length / 3 > TRIANGLES ? MeshoptSimplifier.simplifyWithAttributes(all, P, 3, attributes, 5, [0.4, 0.4, 0.4, 1, 1], null, TRIANGLES * 3, 0.03) : [all, 0];
  const g = ordered({ index: { array: few }, attributes: { position: { array: P, itemSize: 3, count: P.length / 3 }, normal: { array: N, itemSize: 3 }, uv: { array: U, itemSize: 2 } } });
  const count = g.attributes.position.length / 3, short = new Int8Array(count * 4);
  for (let k = 0; k < count; k++) for (let c = 0; c < 3; c++) short[k * 4 + c] = Math.round(g.attributes.normal[k * 3 + c] * 127);
  const primitive = doc.doc.createPrimitive().setIndices(accessor(g.index, Accessor.Type.SCALAR)).setAttribute('POSITION', accessor(g.attributes.position, Accessor.Type.VEC3)).setAttribute('NORMAL', accessor(short, Accessor.Type.VEC4, true).setType(Accessor.Type.VEC4)).setAttribute('TEXCOORD_0', accessor(Uint16Array.from(g.attributes.uv, (v) => Math.round(v * 65535)), Accessor.Type.VEC2, true));
  scene.addChild(doc.doc.createNode(name).setMesh(doc.doc.createMesh(name).addPrimitive(primitive)));
  console.log(name.padEnd(11), `${index.length / 3} -> ${g.index.length / 3} triangles, ${count} corners, error ${error.toFixed(4)}`);
}
if (tiles.size > GRID * GRID) wrong.push(`${tiles.size} materials do not fit on ${GRID * GRID} tiles`);
if (wrong.length) throw new Error([...new Set(wrong)].join('\n'));
console.log('props.glb', await write('props.glb', doc), 'MB,', tiles.size, 'tiles');

if (folder) {
  mkdirSync(folder, { recursive: true });
  const W = GRID * TILE, raw = new Map(await Promise.all([...tiles.values()].flatMap(({ pictures }) => pictures.filter(Boolean).map(async (p) => [p, await load(p)]))));
  for (const [i, kind] of ['color', 'orm', 'normal'].entries()) {
    const sheet = Buffer.alloc(W * W * 3, 128);
    for (const { n, from, pictures } of tiles.values()) {
      if (!pictures[i]) throw new Error(`${from} has no picture for "${kind}"`);
      const file = join(source, `${n}.${kind}.jpg`), inner = TILE - 2 * EDGE;
      writeFileSync(file, raw.get(pictures[i]));
      const rgb = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${inner}:${inner}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }), x0 = (n % GRID) * TILE, y0 = Math.floor(n / GRID) * TILE, clip = (v) => Math.min(inner - 1, Math.max(0, v - EDGE));
      // The outermost pixels go on into the margin, so that smaller versions do not mix neighbours.
      for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) { const a = (clip(y) * inner + clip(x)) * 3, b = ((y0 + y) * W + x0 + x) * 3; rgb.copy(sheet, b, a, a + 3); }
    }
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${W}`, '-i', '-', '-frames:v', '1', join(folder, `props.${kind}.png`)], { input: sheet });
  }
}
