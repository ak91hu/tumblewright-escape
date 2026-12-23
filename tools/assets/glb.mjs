// Binary glTF files compressed with Meshopt, as the rooms (models.mjs) and the things in them (loose.mjs) are written.
import { writeFileSync } from 'node:fs';
import { Accessor, Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';

await MeshoptEncoder.ready;
const OUT = new URL('../../assets-cache/', import.meta.url);

/** Orders vertices and triangles for the compressor and the vertex cache. */
export function ordered(g) {
  const source = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);
  const [remap, unique] = MeshoptEncoder.reorderMesh(source, true, true), attributes = {};
  for (const [name, a] of Object.entries(g.attributes)) {
    const to = new Float32Array(unique * a.itemSize);
    for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) for (let k = 0; k < a.itemSize; k++) to[remap[i] * a.itemSize + k] = a.array[i * a.itemSize + k];
    attributes[name] = to;
  }
  return { attributes, index: unique > 65535 ? source : Uint16Array.from(source) };
}

export function open(name) {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(name);
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  return { doc, scene, accessor: (array, type, normalized = false) => doc.createAccessor().setArray(array).setType(type).setNormalized(normalized).setBuffer(buffer) };
}
/** Writes assets-cache/<name> and returns its size in megabytes. */
export async function write(name, { doc }) {
  const bytes = await new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).writeBinary(doc);
  writeFileSync(new URL(name, OUT), bytes);
  return (bytes.length / 1e6).toFixed(2);
}
export { Accessor, OUT };
