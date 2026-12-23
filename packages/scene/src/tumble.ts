import * as THREE from 'three';
import type { Hard, Thing, V3 } from './builder.ts';
import { LOOSE, stuffOf, type Kind, type Shape, type Stuff } from './loose.ts';

// The physics engine is handed in: the game loads it late, and the script that computes the flood brings its own.
type Engine = any;

/** Who meets whom. The player walks between simple boxes; what lies about meets the exact ones. */
const BIT = { solid: 1, player: 2, hard: 4, big: 8, small: 16, splinter: 32, leaf: 64 };
const group = (is: number, meets: number) => ((is << 16) | meets) >>> 0;
export const GROUPS = {
  solid: group(BIT.solid, BIT.player), player: group(BIT.player, BIT.solid | BIT.big | BIT.leaf), hard: group(BIT.hard, BIT.big | BIT.small | BIT.splinter),
  big: group(BIT.big, 0xffff), small: group(BIT.small, BIT.hard | BIT.big | BIT.small | BIT.leaf), splinter: group(BIT.splinter, BIT.hard | BIT.big | BIT.leaf), leaf: group(BIT.leaf, BIT.player | BIT.big | BIT.small | BIT.splinter),
  /** For rays: where a hand can reach something, and where a foot can stand. */
  seen: group(0xffff, BIT.hard | BIT.big | BIT.small | BIT.leaf), floor: group(0xffff, BIT.solid | BIT.big),
};
/** One piece of a broken thing: its place in the whole, the corners of its hull, and its share of the mass. */
export interface Piece { at: V3; hull: number[]; share: number }
interface Moving { kind: string; body?: Engine; at: THREE.Vector3; turn: THREE.Quaternion; size: number; paint?: Thing['paint'] }
export interface Movable extends Moving { health: number; /** In the hands of the player. */ held?: boolean; /** Broken: only its pieces are left. */ gone?: boolean; v: THREE.Vector3; w: THREE.Vector3 }
export interface Splinter extends Moving { index: number; still: number; v: THREE.Vector3 }
export interface Impact { at: V3; speed: number; kind: string; stuff: Stuff; against: Stuff; mass: number; broke?: boolean; splinter?: boolean }

const UP = new THREE.Matrix4().makeRotationX(-Math.PI / 2), DOWN = UP.clone().invert();
/** How much of an impact arrives, depending on what gives in. */
const HARDNESS: Record<Stuff, number> = { soft: 0.56, paper: 0.6, plastic: 0.85, wood: 0.92, metal: 1, glass: 1, ceramic: 1, stone: 1.08 };
const BOUNCE: Record<Stuff, number> = { soft: 0.05, paper: 0.1, plastic: 0.25, wood: 0.25, metal: 0.3, glass: 0.3, ceramic: 0.25, stone: 0.3 }, GRIP: Record<Stuff, number> = { soft: 0.85, paper: 0.6, plastic: 0.45, wood: 0.45, metal: 0.35, glass: 0.3, ceramic: 0.35, stone: 0.6 };
const G = 9.81;

/** Everything in a world that can be pushed, thrown and broken. */
export class Tumble {
  things: Movable[] = [];
  splinters: Splinter[] = [];
  /** What hit what since the last look. */
  impacts: Impact[] = [];
  /** At most this many pieces lie about; the oldest go first. */
  most = 170;
  #R: Engine; #world: Engine; #pieces: Record<string, Piece[]>; #random: () => number;
  #surface = new Map<number, Stuff>();
  #owner = new Map<number, Movable>();
  /** Put to sleep after one step: a body that is born asleep never learns what it stands on, and falls through it. */
  #fresh: Movable[] = [];
  constructor(R: Engine, world: Engine, pieces: Record<string, Piece[]>, random = Math.random) { this.#R = R; this.#world = world; this.#pieces = pieces; this.#random = random; }

  hard(list: Hard[]) {
    for (const { at, turn: [x, y, z, w], half: [a, b, c], round, m } of list) {
      const stuff = stuffOf(m), shape = round ? this.#R.ColliderDesc.cylinder(b, a) : this.#R.ColliderDesc.cuboid(a, b, c);
      this.#surface.set(this.#world.createCollider(shape.setTranslation(...at).setRotation({ x, y, z, w }).setFriction(GRIP[stuff]).setRestitution(BOUNCE[stuff]).setCollisionGroups(GROUPS.hard)).handle, stuff);
    }
  }
  /** A door leaf or anything else that is moved from outside. */
  surface(collider: Engine, stuff: Stuff) { this.#surface.set(collider.handle, stuff); }
  owner(handle: number) { return this.#owner.get(handle); }

  #shape({ at, size, round, rot }: Shape, k: number) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]), 'ZYX')).setPosition(at[0] * k, at[1] * k, at[2] * k).premultiply(UP).multiply(DOWN), p = new THREE.Vector3(), q = new THREE.Quaternion();
    m.decompose(p, q, new THREE.Vector3());
    const [x, y, z] = size.map((v) => (v / 2) * k);
    return (round ? this.#R.ColliderDesc.cylinder(z, x) : this.#R.ColliderDesc.cuboid(x, z, y)).setTranslation(p.x, p.y, p.z).setRotation(q);
  }

  /** `at` and `turn` place the foot of the thing. It sleeps until something touches it. */
  add(kind: string, at: THREE.Vector3, turn: THREE.Quaternion, { size = 1, paint, asleep = true }: { size?: number; paint?: Thing['paint']; asleep?: boolean } = {}): Movable {
    const R = this.#R, k = LOOSE[kind], mass = k.mass * size ** 3, volume = (s: Shape) => s.size[0] * s.size[1] * s.size[2], all = k.shapes.reduce((n, s) => n + volume(s), 0);
    const centre = [0, 1, 2].map((i) => (i === 2 && k.balance ? k.balance : k.shapes.reduce((n, s) => n + s.at[i] * volume(s), 0) / all) * size) as V3;
    const reach = extent(k).map((v) => v * size * 0.8) as V3, inertia = (a: number, b: number) => (mass / 12) * (a * a + b * b);
    const desc = R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(turn).setAdditionalMassProperties(mass, { x: centre[0], y: centre[2], z: -centre[1] }, { x: inertia(reach[1], reach[2]), y: inertia(reach[0], reach[1]), z: inertia(reach[0], reach[2]) }, { x: 0, y: 0, z: 0, w: 1 })
      .setLinearDamping(k.castors ? 1.1 : 0.08).setAngularDamping(k.castors ? 1.3 : mass < 0.1 ? 1.5 : 0.35).setCcdEnabled(!k.drag);
    const body = this.#world.createRigidBody(desc), loose: Movable = { kind, body, at: at.clone(), turn: turn.clone(), size, paint, health: 1, v: new THREE.Vector3(), w: new THREE.Vector3() };
    for (const [i, s] of k.shapes.entries()) {
      const c = this.#shape(s, size).setDensity(0).setFriction(k.grip ?? GRIP[k.stuff]).setRestitution(k.bounce ?? BOUNCE[k.stuff] * 0.5).setCollisionGroups(k.drag || mass > 4 ? GROUPS.big : GROUPS.small);
      if (k.castors && !i) c.setFriction(0.03).setFrictionCombineRule(R.CoefficientCombineRule.Min);
      const collider = this.#world.createCollider(c, body);
      this.#surface.set(collider.handle, k.stuff);
      this.#owner.set(collider.handle, loose);
    }
    this.things.push(loose);
    if (asleep) this.#fresh.push(loose);
    return loose;
  }
  #drop(m: Moving) {
    if (!m.body) return;
    for (let i = 0; i < m.body.numColliders(); i++) { const { handle } = m.body.collider(i); this.#surface.delete(handle); this.#owner.delete(handle); }
    this.#world.removeRigidBody(m.body);
    m.body = undefined;
  }
  /** Takes a thing out of the world; its picture goes with it. */
  remove(l: Movable) { l.gone = true; this.#drop(l); }

  /** `v` is its speed just before. The pieces fly on with a part of it. What stays in one piece is a new thing. */
  shatter(l: Movable, v: THREE.Vector3, speed: number): Movable | undefined {
    const { kind, at, turn, size, paint } = l, k = LOOSE[kind], w = l.w.clone(), r = this.#random, push = new THREE.Vector3(), middle = new THREE.Vector3(0, extent(k)[2] * size * 0.5, 0).applyQuaternion(turn).add(at);
    this.remove(l);
    for (const [index, piece] of this.#pieces[kind].entries()) {
      const p = new THREE.Vector3(...piece.at).multiplyScalar(size).applyQuaternion(turn).add(at), away = p.clone().sub(middle);
      push.copy(away).normalize().multiplyScalar(0.25 + 0.2 * speed * r()).add(w.clone().cross(away).multiplyScalar(0.5)).addScaledVector(v, 0.25 + 0.35 * r());
      this.splinter({ kind, index, at: p, turn: turn.clone(), size, paint }, push, k.mass * size ** 3 * piece.share);
    }
    const rest = k.rest ? this.add(k.rest, at, turn, { size, paint, asleep: false }) : undefined;
    rest?.body.setLinvel(v.clone().multiplyScalar(0.4), true);
    rest?.body.setAngvel(w.multiplyScalar(0.6), true);
    return rest;
  }
  splinter({ kind, index, at, turn, size, paint }: Omit<Splinter, 'still' | 'v' | 'body'>, v?: THREE.Vector3, mass = 0.05) {
    const s: Splinter = { kind, index, at, turn, size, paint, still: v ? 0 : 9, v: v?.clone() ?? new THREE.Vector3() }, R = this.#R;
    const hull = v && R.ColliderDesc.convexHull(Float32Array.from(this.#pieces[kind][index].hull, (n) => n * size));
    if (v && hull) {
      const spin = () => (this.#random() - 0.5) * 16;
      s.body = this.#world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(turn).setLinvel(v.x, v.y, v.z).setAngvel({ x: spin(), y: spin(), z: spin() }).setAngularDamping(0.6).setCcdEnabled(true));
      this.#world.createCollider(hull.setMass(Math.max(0.004, mass)).setFriction(0.5).setRestitution(0.24).setCollisionGroups(GROUPS.splinter), s.body);
    }
    this.splinters.push(s);
    while (this.splinters.length > this.most) this.#drop(this.splinters.shift()!);
    return s;
  }

  clear() { for (const s of this.splinters) this.#drop(s); this.splinters.length = 0; this.impacts.length = 0; }

  /** One step of the world. `force` acts on what is awake, such as water. */
  step(h: number, force?: (l: Movable, h: number) => void) {
    const { things, splinters } = this;
    for (const l of things) {
      if (l.gone || !l.body || l.body.isSleeping()) continue;
      force?.(l, h);
      l.v.copy(l.body.linvel());
      l.w.copy(l.body.angvel());
    }
    for (const s of splinters) if (s.body) s.v.copy(s.body.linvel());
    this.#world.timestep = h;
    this.#world.step();
    for (const l of this.#fresh.splice(0)) l.body?.sleep();
    for (const l of things.slice()) {
      if (l.gone || !l.body || l.body.isSleeping()) continue;
      const v = l.body.linvel(), w = l.body.angvel(), k = LOOSE[l.kind], reach = Math.max(...extent(k)) * l.size * 0.5;
      l.at.copy(l.body.translation());
      l.turn.copy(l.body.rotation());
      const speed = Math.hypot(v.x - l.v.x, v.y - l.v.y + G * h, v.z - l.v.z) + 0.5 * reach * Math.hypot(w.x - l.w.x, w.y - l.w.y, w.z - l.w.z);
      if (speed < 0.35 || l.held) continue;
      const against = this.#touched(l), given = speed * HARDNESS[against], broke = Boolean(k.tough) && (given >= k.tough! || (given > 0.45 * k.tough! && (l.health -= 0.4 * (given / k.tough!) ** 2) <= 0));
      const middle = new THREE.Vector3(0, extent(k)[2] * l.size * 0.4, 0).applyQuaternion(l.turn).add(l.at);
      this.impacts.push({ at: middle.toArray() as V3, speed, kind: l.kind, stuff: k.stuff, against, mass: k.mass * l.size ** 3, ...(broke && { broke }) });
      if (broke) this.shatter(l, l.v, speed);
    }
    for (const s of splinters) {
      if (!s.body) continue;
      const v = s.body.linvel(), change = Math.hypot(v.x - s.v.x, v.y - s.v.y + G * h, v.z - s.v.z);
      s.at.copy(s.body.translation());
      s.turn.copy(s.body.rotation());
      if (change > 0.9 && s.still === 0) this.impacts.push({ at: s.at.toArray() as V3, speed: change, kind: s.kind, stuff: LOOSE[s.kind].brittle![0] === 'ceramic' || LOOSE[s.kind].brittle![0] === 'pot' ? 'ceramic' : 'glass', against: 'stone', mass: 0.03, splinter: true });
      // A piece that has come to rest needs no physics any more.
      s.still = Math.hypot(v.x, v.y, v.z) < 0.06 ? s.still + h : 0;
      if (s.still > 0.7 || s.at.y < -40) this.#drop(s);
    }
  }
  #touched(l: Movable): Stuff {
    let found: Stuff | undefined;
    for (let i = 0; i < l.body.numColliders(); i++) this.#world.contactPairsWith(l.body.collider(i), (c: Engine) => { if (c.parent()?.handle !== l.body.handle) found ??= this.#surface.get(c.handle); });
    return found ?? 'stone';
  }
}

const sizes = new WeakMap<Kind, V3>();
/** Width, depth and height of all shapes of a kind. */
export function extent(k: Kind): V3 {
  let e = sizes.get(k);
  if (!e) {
    const all = new THREE.Box3();
    for (const { at, size, rot } of k.shapes) all.union(new THREE.Box3(new THREE.Vector3(...size).multiplyScalar(-0.5), new THREE.Vector3(...size).multiplyScalar(0.5)).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]), 'ZYX')).setPosition(...at)));
    sizes.set(k, (e = all.getSize(new THREE.Vector3()).toArray() as V3));
  }
  return e;
}
