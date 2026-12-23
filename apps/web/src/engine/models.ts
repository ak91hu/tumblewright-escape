import type { Hard, Label, MaterialName, Solid, StageName, Thing, V3 } from '@tumblewright/scene';
import * as THREE from 'three/webgpu';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bakedUrl } from './baked';
import { material, type Place } from './materials';
import { prepare } from './parts';

/** A piece of a stage with its levels of detail, finest first. `far` holds the distances at which the next one takes over. */
interface Chunk { centre: THREE.Vector3; levels: THREE.Mesh[]; far: number[]; level: number }
export interface Model { group: THREE.Group; solids: Solid[]; labels: Label[]; anchors: Record<string, V3>; detail: Detail; /** What can be moved, and what it meets. */ things?: Thing[]; hard?: Hard[]; /** What stands outside the windows, which several stages look at. */ outside?: THREE.Group }

/** Share of the switching distance by which a chunk must come closer again before it returns to the finer level. */
const HYSTERESIS = 0.12;
export class Detail {
  #chunks: Chunk[] = [];
  /** `skip` leaves out the finest level on slow machines. */
  #skip: number;
  constructor(skip: number) { this.#skip = skip; }
  /** `from` levels were left out of the file because nobody can come that near. */
  add(levels: THREE.Mesh[], far: number[], centre: THREE.Vector3, from = 0): THREE.Mesh[] {
    const skip = Math.min(Math.max(0, this.#skip - from), levels.length - 1), used = levels.slice(skip);
    if (used.length > 1) this.#chunks.push({ centre, levels: used, far: far.slice(skip), level: -1 });
    return used;
  }
  /** Shows one level of every chunk. `force` ignores the hysteresis, e.g. after a jump. Returns whether anything changed. */
  look(from: THREE.Vector3, force = false): boolean {
    let changed = false;
    for (const c of this.#chunks) {
      const d = c.centre.distanceTo(from);
      let level = 0;
      while (level < c.far.length && d > c.far[level] * (!force && c.level > level ? 1 - HYSTERESIS : 1)) level++;
      if (level === c.level) continue;
      c.level = level;
      c.levels.forEach((m, i) => { m.visible = i === level; });
      changed = true;
    }
    return changed;
  }
  /** Makes every level visible, so that the compiler meets all of them. The next look puts it right. */
  all() { for (const c of this.#chunks) { c.level = -1; for (const m of c.levels) m.visible = true; } }
}

/** Things on this layer are missing in the mirror image of the water, which would draw them a second time. */
export const UNMIRRORED = 1;
/** Small things of the office, which nobody can make out through the pane of the closed fire door. */
export const SMALL = 2;
/** What only the map of the sun sees, because it lies out of the picture. */
export const SHADE = 3;
/** Lets a camera see every layer. */
export const seeAll = (camera: THREE.Object3D) => { camera.layers.enable(UNMIRRORED); camera.layers.enable(SMALL); };
/** The flooded stairwell sees the office through a narrow pane only; its water mirrors nothing but these. */
const MIRRORED = new Set(['panel', 'ceiling', 'carpet', 'wall', 'laminate']);

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Loads the static geometry of a stage (tools/assets/models.mjs) and, once the light of the place is `ready`, gives it the materials. */
export async function loadModel(stage: StageName, place: Place, skip: number, file: string, ready: Promise<unknown>): Promise<Model> {
  const [{ scene }, fine] = await Promise.all([loader.loadAsync(bakedUrl(`${file}.glb`)), skip || file !== stage ? undefined : loader.loadAsync(bakedUrl(`${file}.fine.glb`)), ready]), group = new THREE.Group(), outside = new THREE.Group(), detail = new Detail(skip);
  scene.updateMatrixWorld(true);
  const nearest = new Map(fine?.scene.children.map((o) => [o.userData.at as number, o as THREE.Mesh]));
  for (const [i, node] of scene.children.entries()) {
    const { material: name, far, small, from = 0, fine: apart, trim, outside: beyond } = node.userData as { material: MaterialName; far: number[]; small: boolean; from?: number; fine?: boolean; trim?: boolean; outside?: boolean };
    if (skip && trim) continue;
    const m = material(name, place, 'uv1' in ((node.children[0] as THREE.Mesh).geometry?.attributes ?? {}));
    const levels = [...node.children].sort((a, b) => a.userData.level - b.userData.level) as THREE.Mesh[], first = nearest.get(i), missing = apart && !first ? 1 : 0;
    if (first) levels.unshift(first);
    for (const mesh of detail.add(levels, far.slice(missing), node.position.clone(), from + missing)) {
      mesh.applyMatrix4(node.matrix);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      if (stage === 'office' && !MIRRORED.has(name)) mesh.layers.set(small ? SMALL : UNMIRRORED);
      if (stage === 'stairs' && small) mesh.layers.set(UNMIRRORED);
      (beyond ? outside : group).add(prepare(mesh, name, m));
    }
  }
  return { group, detail, ...(outside.children.length && { outside }), ...(scene.userData as Pick<Model, 'solids' | 'labels' | 'anchors' | 'things' | 'hard'>) };
}
