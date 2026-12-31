import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FINDS, toWorld, type StageName } from '@tumblewright/scene';
import { bakedUrl } from './baked';
import { loadPhotos } from './ktx';
import { lit, type Room } from './materials';
import { UNMIRRORED } from './models';

let asset: Promise<[Map<string, THREE.BufferGeometry>, Awaited<ReturnType<typeof loadPhotos>>]> | undefined;
const load = (anisotropy: number) => (asset ??= Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(bakedUrl('props.glb')).then(({ scene }) => new Map((scene.children as THREE.Mesh[]).map((o) => [o.name, o.geometry]))), loadPhotos('props', anisotropy)]).catch((e) => { asset = undefined; throw e; }));

/** The scanned things of a stage (packages/scene/src/found.ts). They share one material. */
export async function finds(stage: StageName, room: Room, anisotropy: number): Promise<THREE.Group> {
  const group = new THREE.Group(), list = FINDS.filter((f) => f.stage === stage);
  if (!list.length) return group;
  const [models, photos] = await load(anisotropy), material = lit(new THREE.MeshStandardNodeMaterial(photos), room);
  for (const { model, at, yaw } of list) {
    const mesh = new THREE.Mesh(models.get(model)!, material);
    mesh.position.set(...toWorld(at));
    mesh.rotation.y = yaw;
    mesh.castShadow = mesh.receiveShadow = true;
    if (stage === 'office') mesh.layers.set(UNMIRRORED);
    group.add(mesh);
  }
  return group;
}
