// Makes the three people of the building light enough for a browser: node tools/assets/people.mjs <output folder>
// Their models and movements come from the OpenGame Character Database. They may be used in a game but not passed on, so
// the workflow keeps the result encrypted (tools/vault.mjs lock), and nothing of it is written to assets-cache/ or git.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { ordered } from './glb.mjs';

const PEOPLE = { noemi: 'noemi-vermeulen.f89d042a7dbb2fd6', mireille: 'mireille-boudreau.b05fadd817ec537c', subrata: 'subrata-chatterjee.f37742fd14380b3c' };
const CLIPS = { walk: 'standard_walk.da95cdace572dee2', stroll: 'happy_walk.69f922d8e13dc99a', breathe: 'breathing_idle.f5a519d8f340e369', neutral: 'neutral_idle.c748684b4d90ec17', happy: 'happy_idle.32dc311bbd18d15a', look: 'look_around_idle.9ebfc2ffd82bec2f', wave: 'waving.561ba4e94754a670', agree: 'acknowledging.a5387a00e3358878', nod: 'head_nod_yes.3f39fc62b9733c7a', point: 'pointing_forward.2f31411d09d9e654' };
/** Their pictures lie in thousands of small patches, whose seams would tear with fewer triangles. */
const LARGEST = { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 };
const TRIANGLES = 48000, out = process.argv[2], base = 'https://characters.opengame.io/';
if (!out) throw new Error('Where to? node tools/assets/people.mjs <output folder>');
mkdirSync(out, { recursive: true });
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const load = async (path) => { const r = await fetch(`${base}${path}.glb?via=mcp`, { headers: { 'user-agent': 'escape-room-assets/1.0' } }); if (!r.ok) throw new Error(`${path}: ${r.status}`); return io.readBinary(new Uint8Array(await r.arrayBuffer())); };
const compressed = (doc) => { doc.createExtension(KHRMeshQuantization).setRequired(true); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE }); };
const save = async (name, doc) => { const bytes = await io.writeBinary(doc); writeFileSync(join(out, name), bytes); console.log(name, (bytes.length / 1e6).toFixed(2), 'MB'); };

await Promise.all(Object.entries(PEOPLE).map(async ([name, path]) => {
  const doc = await load(`p/${path}`), root = doc.getRoot(), p = root.listMeshes()[0].listPrimitives()[0], look = p.getMaterial();
  for (const [kind, t] of [['color', look.getBaseColorTexture()], ['normal', look.getNormalTexture()], ['orm', look.getMetallicRoughnessTexture()]]) writeFileSync(join(out, `${name}.${kind}.jpg`), t.getImage());
  // Whole numbers that stand for fractions become fractions here.
  const values = (key) => { const a = p.getAttribute(key), array = a.getArray(); return a.getNormalized() ? Float32Array.from(array, (v) => Math.max(-1, v / LARGEST[array.constructor.name])) : array; }, P = values('POSITION'), N = values('NORMAL'), U = values('TEXCOORD_0'), n = P.length / 3, attributes = new Float32Array(n * 5);
  for (let k = 0; k < n; k++) attributes.set([N[k * 3], N[k * 3 + 1], N[k * 3 + 2], U[k * 2], U[k * 2 + 1]], k * 5);
  const all = Uint32Array.from(p.getIndices().getArray()), [few, error] = MeshoptSimplifier.simplifyWithAttributes(all, P, 3, attributes, 5, [0.1, 0.1, 0.1, 0.5, 0.5], null, TRIANGLES * 3, 1);
  const item = (key, itemSize) => ({ array: values(key), itemSize, count: n }), g = ordered({ index: { array: few }, attributes: { position: item('POSITION', 3), normal: item('NORMAL', 3), uv: item('TEXCOORD_0', 2), joints: item('JOINTS_0', 4), weights: item('WEIGHTS_0', 4) } }), count = g.attributes.position.length / 3;
  const normal = new Int8Array(count * 4), weights = new Uint8Array(count * 4);
  for (let k = 0; k < count; k++) {
    for (let c = 0; c < 3; c++) normal[k * 4 + c] = Math.round(g.attributes.normal[k * 3 + c] * 127);
    const w = [0, 1, 2, 3].map((c) => Math.round(g.attributes.weights[k * 4 + c] * 255));
    w[w.indexOf(Math.max(...w))] += 255 - w.reduce((a, b) => a + b);
    weights.set(w, k * 4);
  }
  const buffer = root.listBuffers()[0], put = (key, array, type, normalized = false) => p.setAttribute(key, doc.createAccessor().setArray(array).setType(type).setNormalized(normalized).setBuffer(buffer)), old = [...p.listAttributes(), p.getIndices()];
  console.log(name, ['POSITION', 'NORMAL', 'TEXCOORD_0', 'WEIGHTS_0'].map((k) => `${k} ${p.getAttribute(k).getArray().constructor.name}`).join(', '));
  // Steps of an eighth of a millimetre compress better.
  put('POSITION', g.attributes.position.map((v) => Math.round(v * 8192) / 8192), 'VEC3');
  put('NORMAL', normal, 'VEC4', true);
  put('TEXCOORD_0', g.attributes.uv.map((v) => Math.round(v * 16384) / 16384), 'VEC2');
  put('JOINTS_0', Uint8Array.from(g.attributes.joints), 'VEC4');
  put('WEIGHTS_0', weights, 'VEC4', true);
  p.setIndices(doc.createAccessor().setArray(g.index).setType('SCALAR').setBuffer(buffer)).setMaterial(null);
  for (const a of old) a.dispose();
  look.dispose();
  for (const t of root.listTextures()) t.dispose();
  compressed(doc);
  console.log(`${name}: ${all.length / 3} -> ${g.index.length / 3} triangles, ${count} corners, error ${error.toFixed(4)}`);
  await save(`people-${name}.glb`, doc);
}));

// One file with all movements: a node for every bone, and every second key of the turns.
const moves = new Document(), buffer = moves.createBuffer(), scene = moves.createScene('moves'), bones = new Map();
const loaded = await Promise.all(Object.entries(CLIPS).map(async ([name, path]) => [name, await load(`a/${path}`)]));
for (const [name, doc] of loaded) {
  const to = moves.createAnimation(name), times = new Map();
  for (const c of doc.getRoot().listAnimations()[0].listChannels()) {
    const bone = c.getTargetNode().getName(), path = c.getTargetPath(), s = c.getSampler(), T = s.getInput().getArray(), V = s.getOutput().getArray(), size = path === 'rotation' ? 4 : 3;
    if (path === 'scale' || (path === 'translation' && !bone.endsWith('Hips'))) continue;
    const keep = [...T.keys()].filter((k) => k % 2 === 0 || k === T.length - 1), id = `${keep.length}/${T.at(-1)}`;
    if (!bones.has(bone)) { bones.set(bone, moves.createNode(bone)); scene.addChild(bones.get(bone)); }
    if (!times.has(id)) times.set(id, moves.createAccessor().setArray(Float32Array.from(keep, (k) => T[k])).setType('SCALAR').setBuffer(buffer));
    const picked = keep.flatMap((k) => [...V.subarray(k * size, k * size + size)]), array = path === 'rotation' ? Int16Array.from(picked, (v) => Math.round(v * 32767)) : Float32Array.from(picked);
    const sampler = moves.createAnimationSampler().setInput(times.get(id)).setOutput(moves.createAccessor().setArray(array).setType(size === 4 ? 'VEC4' : 'VEC3').setNormalized(size === 4).setBuffer(buffer)).setInterpolation('LINEAR');
    to.addSampler(sampler).addChannel(moves.createAnimationChannel().setTargetNode(bones.get(bone)).setTargetPath(path).setSampler(sampler));
  }
}
compressed(moves);
await save('people-moves.glb', moves);
