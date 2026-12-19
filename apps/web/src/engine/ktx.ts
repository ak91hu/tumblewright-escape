import * as THREE from 'three/webgpu';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import transcoderScript from 'three/addons/libs/basis/basis_transcoder.js?url';
import transcoderWasm from 'three/addons/libs/basis/basis_transcoder.wasm?url';
import { PATTERNED, surface, type MaterialName, type StageName } from '@tumblewright/scene';
import { bakedUrl } from './baked';

let loader: KTX2Loader;
/** Finds out which compressed formats the graphics card reads. */
export function prepareTextures(renderer: THREE.WebGPURenderer) {
  if (loader) return;
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => (url.endsWith('basis_transcoder.js') ? transcoderScript : url.endsWith('basis_transcoder.wasm') ? transcoderWasm : url));
  loader = new KTX2Loader(manager).setWorkerLimit(2).detectSupport(renderer);
}
/** The page with one fixed view loads smaller pictures of the office. */
let prefix = '';
export const useSmallPictures = () => { prefix = 'desk.'; };
const load = (name: string) => loader.loadAsync(bakedUrl(name)), loadSized = (name: string) => load(prefix + name);

export interface SurfaceTextures { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture; aoMap: THREE.Texture }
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
    const [map, normalMap, orm] = await Promise.all(['color', 'normal', 'orm'].map((kind) => loadSized(`${name}.${kind}.ktx2`))), { m } = surface(name).tex!;
    for (const t of [map, normalMap, orm]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = anisotropy;
      // Coordinates are in metres.
      t.repeat.set(1 / m, 1 / m);
    }
    surfaces.set(name, { map, normalMap, roughnessMap: orm, aoMap: orm });
  }));
}
export function surfaceTextures(name: MaterialName): SurfaceTextures {
  const t = surfaces.get(name);
  if (!t) throw new Error(`The pictures of "${name}" are not loaded; is it missing in PATTERNED?`);
  return t;
}

/** The moving flood, see BURST. */
export const loadBurst = () => load('burst.vat.ktx2');
export const loadLightmap = (stage: StageName): Promise<THREE.Texture> => load(`${stage}.light.ktx2`);
/** The stage as seen from the middle of the room, for reflections. */
export async function loadPanorama(stage: StageName): Promise<THREE.Texture> {
  const t = await loadSized(`${stage}.pano.ktx2`);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
