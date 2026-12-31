import * as THREE from 'three/webgpu';
import { float, length, smoothstep, uv } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { bakedUrl, hasBaked } from './baked';
import { loadPhotos } from './ktx';
import { lit, Room } from './materials';
import { UNMIRRORED } from './models';

type N = any;
export const WHO = ['noemi', 'mireille', 'subrata'] as const;
export type Who = (typeof WHO)[number];
export type Gesture = 'wave' | 'agree' | 'nod' | 'point';
/** Metres per second at which the feet of the two walks do not slide. */
const STRIDE: Record<string, number> = { walk: 1.42, stroll: 1.53 };
/** How each of them stands and walks, and how fast. */
const HABITS: Record<Who, { rest: string[]; walk: string; pace: number }> = {
  noemi: { rest: ['happy', 'breathe', 'look'], walk: 'stroll', pace: 1.05 },
  mireille: { rest: ['neutral', 'look', 'breathe'], walk: 'walk', pace: 1.05 },
  subrata: { rest: ['breathe', 'look', 'neutral'], walk: 'walk', pace: 1.2 },
};

/** Somebody who walks about in the building. Positions are three.js positions, on the floor. */
export class Person {
  root = new THREE.Group();
  readonly who: Who;
  /** The light of the room that this person is in. */
  light = new Room(true);
  path: [number, number][] = [];
  /** What this person looks at while standing. */
  facing?: THREE.Vector3;
  #mixer: THREE.AnimationMixer;
  #actions = new Map<string, THREE.AnimationAction>();
  #now?: THREE.AnimationAction;
  #gesture = 0;
  #rest = 0;
  #style = 0;

  constructor(who: Who, model: THREE.Object3D, photos: Awaited<ReturnType<typeof loadPhotos>>, clips: THREE.AnimationClip[]) {
    this.who = who;
    const material = lit(new THREE.MeshStandardNodeMaterial({ ...photos, side: THREE.DoubleSide }), this.light, undefined, 0.5);
    model.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      o.material = material;
      o.receiveShadow = true;
      // Wide enough for every movement, so that it need not be measured again.
      o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.4);
      o.layers.set(UNMIRRORED);
    });
    // The map of the sun is drawn only when something large moves; a walk must not cost that much.
    const shade = new THREE.MeshBasicNodeMaterial({ color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    shade.opacityNode = smoothstep(1, 0.05, length((uv() as N).sub(0.5).mul(2))).mul(float(0.55));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85).rotateX(-Math.PI / 2), shade);
    ground.position.y = 0.006;
    ground.layers.set(UNMIRRORED);
    this.root.add(model, ground);
    this.root.name = who;
    this.root.visible = false;
    this.#mixer = new THREE.AnimationMixer(model);
    for (const clip of clips) this.#actions.set(clip.name, this.#mixer.clipAction(clip));
    const { rest, walk, pace } = HABITS[who];
    this.#actions.get(walk)!.timeScale = pace / STRIDE[walk];
    this.#play(rest[0]);
    this.#mixer.update(Math.random() * 3);
  }

  #play(name: string, once = false) {
    const next = this.#actions.get(name)!;
    if (next === this.#now) return;
    next.reset().setEffectiveWeight(1).setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity).play();
    next.clampWhenFinished = once;
    if (this.#now) next.crossFadeFrom(this.#now, 0.35, false);
    this.#now = next;
  }
  gesture(name: Gesture) {
    if (this.#now === this.#actions.get(name)) return;
    this.#play(name, true);
    this.#gesture = this.#actions.get(name)!.getClip().duration - 0.3;
  }
  place(x: number, y: number, z: number, yaw: number) { this.root.position.set(x, y, z); this.root.rotation.y = yaw; this.path = []; }
  /** Moves on. `wait` keeps the feet still, e.g. because the player is in the way. */
  update(dt: number, wait: boolean) {
    const p = this.root.position, { rest, walk, pace } = HABITS[this.who], next = this.path[0];
    let to = this.facing && new THREE.Vector3().subVectors(this.facing, p), going = false;
    if (next && !wait) {
      to = new THREE.Vector3(next[0] - p.x, 0, -next[1] - p.z);
      const distance = Math.hypot(to.x, to.z), off = this.#turn(to, dt, 4.5);
      going = true;
      if (off < 0.9) { const step = Math.min(distance, dt * pace * (1 - off * 0.6)); if (distance > 1e-4) { p.x += (to.x / distance) * step; p.z += (to.z / distance) * step; } }
      if (distance < 0.06) this.path.shift();
    } else if (to) this.#turn(to, dt, 3);
    this.#gesture -= dt;
    if (going) { this.#gesture = 0; this.#play(walk); }
    else if (this.#gesture <= 0) {
      // Every now and then another way of standing.
      if ((this.#rest -= dt) < 0) { this.#rest = 7 + Math.random() * 9; this.#style = Math.floor(Math.random() * rest.length); }
      this.#play(rest[this.#style]);
    }
    if (this.root.visible) this.#mixer.update(dt);
  }
  /** Turns towards a direction and returns how far it still is, in radians. The models look along +z. */
  #turn(to: THREE.Vector3, dt: number, speed: number): number {
    const yaw = Math.atan2(to.x, to.z), off = Math.atan2(Math.sin(yaw - this.root.rotation.y), Math.cos(yaw - this.root.rotation.y));
    this.root.rotation.y += THREE.MathUtils.clamp(off, -dt * speed, dt * speed);
    return Math.abs(off);
  }
}

/** The three people, or nobody where the key to their files is missing (tools/assets/people.mjs). */
export async function loadPeople(anisotropy: number): Promise<Person[]> {
  if (!hasBaked('people-moves.glb')) return [];
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), { animations } = await loader.loadAsync(bakedUrl('people-moves.glb'));
  return Promise.all(WHO.map(async (who) => { const [{ scene }, photos] = await Promise.all([loader.loadAsync(bakedUrl(`people-${who}.glb`)), loadPhotos(`people-${who}`, anisotropy)]); return new Person(who, scene, photos, animations); }));
}
