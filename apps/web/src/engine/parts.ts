import * as THREE from 'three/webgpu';
import { Builder, type Label } from '@tumblewright/scene';
import { picture, type Picture } from './labels';
import { material, near, PLACES, type Place } from './materials';

const NO_SHADOW = new Set(['panel', 'downlight', 'guardYellow', 'carpet', 'paving', 'sidewalk', 'asphalt', 'mud', 'grass', 'weeds', 'bulkheadLit', 'duskGlass', 'ember', 'fireWindow', 'farWindow', 'farBuilding']);

/** Large and expensive to shade. Drawn after the things that stand on it, so that covered pixels are never shaded. */
const GROUND = new Set(['carpet', 'lobbyFloor', 'paving', 'sidewalk', 'asphalt', 'mud', 'grass']);
const PLANTS = new Set(['leaves', 'weeds']);

/** Shadows and drawing order of a mesh with the given material. */
export function prepare(mesh: THREE.Mesh, name: string, m: THREE.Material): THREE.Mesh {
  mesh.name = name;
  mesh.material = m;
  mesh.castShadow = !m.transparent && !NO_SHADOW.has(name);
  mesh.receiveShadow = !m.transparent;
  mesh.renderOrder = m.transparent || PLANTS.has(name) ? 2 : GROUND.has(name) ? 1 : 0;
  return mesh;
}

/** The signs, notes and screens of a place. */
export function signs(labels: Label[], group: THREE.Group, place: Place, anisotropy = 8, password = ''): Map<string, Picture> {
  const pictures = new Map<string, Picture>();
  for (const label of labels) {
    const p = picture(label, place, anisotropy, password);
    if (!pictures.has(label.id)) pictures.set(label.id, p);
    group.add(p);
  }
  return pictures;
}

/** Turns collected geometry into meshes, one per material. */
export function meshes(b: Builder, place: Place): { group: THREE.Group; pictures: Map<string, Picture> } {
  const group = new THREE.Group();
  if (!near) for (const [name, list] of b.parts) { const rest = list.filter((g) => !g.userData.trim); if (rest.length) b.parts.set(name, rest); else b.parts.delete(name); }
  for (const [name, geometry] of b.merged()) { const m = material(name, place); group.add(prepare(new THREE.Mesh(geometry, m), name, m)); }
  return { group, pictures: signs(b.labels, group, place) };
}

/** A separate object, by default lit as something that moves between rooms. */
export function part(work: (b: Builder) => void, place: Place = PLACES.moving, seed = 7): THREE.Group {
  const b = new Builder(seed);
  b.lean = !near;
  work(b);
  return meshes(b, place).group;
}
