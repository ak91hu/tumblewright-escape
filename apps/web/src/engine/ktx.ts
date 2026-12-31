import * as THREE from 'three/webgpu';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { PATTERNED, SHARP, surface, type MaterialName, type StageName } from '@tumblewright/scene';
import { bakedUrl } from './baked';
import type { Track } from './water';

let loader: KTX2Loader;
/** Finds out which compressed formats the graphics card reads. */
export function prepareTextures(renderer: THREE.WebGPURenderer) {
  if (loader) return;
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => (/^\/basis_transcoder\.(js|wasm)$/.test(url) ? bakedUrl(url.slice(1)) : url));
  loader = new KTX2Loader(manager).setTranscoderPath('/').setWorkerLimit(2).detectSupport(renderer);
}
/** The pages of the two puzzles load smaller pictures of the office. */
let prefix = '';
export const useSmallPictures = () => { prefix = 'desk.'; };
const load = (name: string) => loader.loadAsync(bakedUrl(name)), loadSized = (name: string) => load(prefix + name);

export interface SurfaceTextures { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture }
const surfaces = new Map<MaterialName, SurfaceTextures>();
/** Four twigs: colour with a cut-out, and the surface of the leaves. */
let leaves: Promise<THREE.Texture[]> | undefined;
export let leafTextures: THREE.Texture[] = [];

/** Pictures of the patterned surfaces of a stage. They have to be here before the materials are made. */
export async function loadSurfaces(stage: StageName, anisotropy: number): Promise<void> {
  if (stage !== 'stairs') {
    leaves ??= Promise.all(['color', 'normal'].map((kind) => loadSized(`leaves.leaf${kind}.ktx2`)));
    leafTextures = await leaves;
    for (const t of leafTextures) t.anisotropy = anisotropy;
  }
  await Promise.all(PATTERNED[stage].filter((name) => !surfaces.has(name)).map(async (name) => {
    const [color, normal, orm] = await Promise.all(['color', 'normal', 'orm'].map((kind) => loadSized(`${name}.${kind}.ktx2`))), { m } = surface(name).tex!;
    for (const t of [color, normal, orm]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = anisotropy;
      // Coordinates are in metres.
      t.repeat.set(1 / m, 1 / m);
    }
    surfaces.set(name, { color, normal, orm });
  }));
}
export function surfaceTextures(name: MaterialName): SurfaceTextures {
  const t = surfaces.get(name);
  if (!t) throw new Error(`The pictures of "${name}" are not loaded; is it missing in PATTERNED?`);
  return t;
}

/** Scanned things and people: colours as in a photograph, relief, and occlusion, roughness and metal in one picture. */
export async function loadPhotos(name: string, anisotropy: number) {
  const [map, normalMap, orm] = await Promise.all(['photo', 'normal', 'orm'].map((kind) => load(`${name}.${kind}.ktx2`)));
  for (const t of [map, normalMap, orm]) t.anisotropy = anisotropy;
  return { map, normalMap, aoMap: orm, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1 };
}
/** The moving flood, see BURST. */
export const loadBurst = () => Promise.all([load('burst.vat.ktx2'), fetch(bakedUrl('burst.tracks.json')).then((r) => r.json() as Promise<Track[]>)]);
export const loadLightmap = (stage: StageName): Promise<THREE.Texture> => load(`${stage}.light.ktx2`);
/** Puts a picture with twice the detail in the place of the one that a stage starts with. */
async function refine(name: string, t: THREE.Texture) {
  const { source, mipmaps } = await load(name);
  // The renderer keeps the size of a picture until it is disposed of.
  t.dispose();
  Object.assign(t, { source, mipmaps });
  t.needsUpdate = true;
}
const refined = new Set<string>();
/** One after the other, so that a frame takes in no more than one of them. */
export async function refineStage(stage: StageName, lightmap: THREE.Texture) {
  await refine(`${stage}.fine.light.ktx2`, lightmap);
  for (const name of SHARP) {
    const t = surfaces.get(name);
    if (!t || refined.has(name) || !PATTERNED[stage].includes(name)) continue;
    refined.add(name);
    for (const kind of ['normal', 'color', 'orm'] as const) await refine(`${name}.fine.${kind}.ktx2`, t[kind]);
  }
}
/** The stage as seen from the middle of the room, for reflections. The small one is only for a page on which nothing moves. */
export async function loadPanorama(stage: StageName, small: boolean): Promise<THREE.Texture> {
  const t = await load(`${small ? 'desk.' : ''}${stage}.pano.ktx2`);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
