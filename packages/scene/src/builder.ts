import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MaterialName } from './palette.ts';

export type V3 = [number, number, number];
/** Box collider in world (y-up) coordinates. */
export interface Solid { center: V3; half: V3; yaw: number; /** Rotation around the world x axis, for ramps. */ pitch?: number }
/** What lies about can rest on this and run into it: a box or an upright cylinder as exact as the picture, turned by a quaternion. */
export interface Hard { at: V3; turn: [number, number, number, number]; half: V3; round?: boolean; /** What it is made of, see stuffOf. */ m: MaterialName }
/** Something that the player can move, throw and mostly break; `kind` is one of LOOSE. `paint` gives it other materials than its kind. */
export interface Thing { kind: string; at: V3; yaw: number; size?: number; paint?: Partial<Record<MaterialName, MaterialName>> }
/** A quad whose picture is drawn by the app (signs, notes, screens). Corners: top-left, top-right, bottom-left. */
export interface Label { id: string; position: V3; quaternion: [number, number, number, number]; size: [number, number] }

interface Opts { bevel?: number; /** Radius of truly round edges, for things that the player sees from close by. */ round?: number; steps?: number; rot?: V3; solid?: boolean }

const UP = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
/** Blender (z up) to three.js (y up). */
export const toWorld = ([x, y, z]: V3): V3 => [x, z, -y];

export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Box with one bevel segment whose normals blend between the faces, so that edges catch highlights. */
function bevelBox([sx, sy, sz]: V3, bevel: number): THREE.BufferGeometry {
  const h: V3 = [sx / 2, sy / 2, sz / 2], b = Math.min(bevel, sx / 2.5, sy / 2.5, sz / 2.5);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  // Vertex of a corner (signs) as seen from the face along `axis`.
  const vert = (s: V3, axis: number) => (((s[0] > 0 ? 4 : 0) + (s[1] > 0 ? 2 : 0) + (s[2] > 0 ? 1 : 0)) * 3 + axis);
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let a = 0; a < 3; a++) {
    const s = [x, y, z], p = s.map((v, i) => v * (i === a ? h[i] : h[i] - b));
    pos.push(...p);
    nor.push(...s.map((v, i) => (i === a ? v : 0)));
    uv.push(a === 0 ? p[1] : p[0], a === 2 ? p[1] : p[2]);
  }
  const P = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (a: number, b2: number, c: number) => {
    const A = P(a), n = P(b2).sub(A).cross(P(c).sub(A));
    if (n.dot(A.add(P(b2)).add(P(c))) >= 0) idx.push(a, b2, c); else idx.push(a, c, b2);
  };
  const quad = (a: number, b2: number, c: number, d: number) => { tri(a, b2, c); tri(a, c, d); };
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    const at = (sa: number, su: number, sv: number): V3 => { const s: V3 = [0, 0, 0]; s[a] = sa; s[u] = su; s[v] = sv; return s; };
    for (const s of [-1, 1]) {
      quad(vert(at(s, -1, -1), a), vert(at(s, 1, -1), a), vert(at(s, 1, 1), a), vert(at(s, -1, 1), a));
      if (b > 0) for (const t of [-1, 1]) {
        // Edge between the faces +-u and +-v, running along a.
        const p = at(-1, s, t), q = at(1, s, t);
        quad(vert(p, u), vert(q, u), vert(q, v), vert(p, v));
      }
    }
  }
  if (b > 0) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(vert([x, y, z], 0), vert([x, y, z], 1), vert([x, y, z], 2));
  return geometry(pos, nor, uv, idx);
}

/** Cartons that have been handled: every corner gives in a little, never beyond its box. */
function dent(g: THREE.BufferGeometry, at: V3, size: V3) {
  if (Math.min(...size) < 0.02) return;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const s = [p.getX(i), p.getY(i), p.getZ(i)].map(Math.sign), k = (n: number) => 1 - 0.022 * (0.5 + 0.5 * Math.sin(at[0] * 91 + at[1] * 57 + s[0] * 5 + s[1] * 9 + s[2] * 14 + n * 3));
    p.setXY(i, p.getX(i) * k(0), p.getY(i) * k(1));
  }
}

/** Box whose edges and corners are round, `n` steps each. */
function roundBox(size: V3, r: number, n: number): THREE.BufferGeometry {
  const h = size.map((v) => v / 2), k = Math.min(r, ...h), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], p = new THREE.Vector3(), core = new THREE.Vector3();
  const line = (v: number) => [...Array.from({ length: n + 1 }, (_, i) => -(v - k) - k * Math.tan(((n - i) / n) * (Math.PI / 4))), ...Array.from({ length: n + 1 }, (_, i) => v - k + k * Math.tan((i / n) * (Math.PI / 4)))];
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3, us = line(h[u]), vs = line(h[v]), first = pos.length / 3, row = us.length;
    vs.forEach((y, j) => us.forEach((x, i) => {
      p.setComponent(a, s * h[a]).setComponent(u, x).setComponent(v, y);
      core.set(...(p.toArray().map((q, c) => Math.max(k - h[c], Math.min(h[c] - k, q))) as V3));
      p.sub(core).normalize();
      nor.push(p.x, p.y, p.z);
      p.multiplyScalar(k).add(core);
      pos.push(p.x, p.y, p.z);
      uv.push(a === 0 ? p.y : p.x, a === 2 ? p.y : p.z);
      if (i && j) { const q = first + j * row + i; if (s > 0) idx.push(q - row - 1, q - row, q, q - row - 1, q, q - 1); else idx.push(q - row - 1, q, q - row, q - row - 1, q - 1, q); }
    }));
  }
  return geometry(pos, nor, uv, idx);
}

function geometry(pos: number[], nor: number[] | null, uv: number[], idx: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  return g;
}

const rotation = (r: V3) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r[0], r[1], r[2], 'ZYX'));

/** Collects geometry in Blender coordinates and merges it by material; every scene costs a few dozen draw calls. */
export class Builder {
  parts = new Map<MaterialName, THREE.BufferGeometry[]>();
  solids: Solid[] = [];
  labels: Label[] = [];
  anchors: Record<string, V3> = {};
  random: () => number;
  /** Level of detail: 0 near, 1 without bevels and with half of the segments, 2 for far away. All levels hold the same parts in the same order. */
  detail: 0 | 1 | 2 = 0;
  /** Set by the light baker: scenes may add large emitters instead of tiny lamps. */
  baking = false;
  /** Set for the rooms of the game and their light: what can be moved is only listed here, and the game places it. Everywhere else it is built in place. */
  things?: Thing[];
  /** Set for the rooms of the game: boxes and cylinders that carry the things. */
  hard?: Hard[];
  /** Set by the collision test: geometry grouped by object. */
  items?: { name: string; parts: THREE.BufferGeometry[] }[];
  #item?: { name: string; parts: THREE.BufferGeometry[] };
  #frame = new THREE.Matrix4();

  constructor(seed = 7) { this.random = rng(seed); }
  uniform(a: number, b: number) { return a + (b - a) * this.random(); }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.random() * list.length)]; }

  /** For slow machines: the finest level with half of the segments and without the finest rounding. */
  lean = false;

  /** Segments of a round thing at the current level of detail. */
  segs(n: number, least = 6) { return Math.max(Math.min(n, least), Math.ceil(n / 2 ** (this.lean ? 1 : this.detail))); }

  /** Runs `work` in a frame moved to `at` and turned by `yaw` around the vertical axis. */
  in(at: V3, yaw: number, work: () => void, scale = 1) {
    const saved = this.#frame.clone();
    this.#frame.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), yaw), new THREE.Vector3(scale, scale, scale)));
    work();
    this.#frame = saved;
  }

  /** The same with a free turn; Euler angles in Blender axes. Not for colliders. */
  pose(at: V3, rot: V3, work: () => void) {
    const saved = this.#frame.clone();
    this.#frame.multiply(rotation(rot).setPosition(...at));
    work();
    this.#frame = saved;
  }

  /** Small things that only show from close by: the simpler levels of a model leave them out. */
  trim(work: () => void) {
    const outer = this.#trim;
    this.#trim = true;
    work();
    this.#trim = outer;
  }
  #trim = false;

  /** Marks everything that `work` builds as one object for the collision test. */
  item(name: string, work: () => void) {
    const outer = this.#item;
    if (this.items && !outer) this.items.push((this.#item = { name, parts: [] }));
    work();
    this.#item = outer;
  }

  /** A thing that can be moved, `at` its foot. Its own chance leaves that of the room as it is. */
  loose(kind: string, at: V3, yaw: number, work: () => void, { size = 1, paint }: Pick<Thing, 'size' | 'paint'> = {}) {
    const upright = this.#frame.elements[10] > 0.999 * this.#frame.getMaxScaleOnAxis(), chance = this.random;
    if (this.things && upright) {
      const e = this.#frame.elements, p = new THREE.Vector3(...at).applyMatrix4(this.#frame).applyMatrix4(UP), scale = size * this.#frame.getMaxScaleOnAxis();
      this.things.push({ kind, at: p.toArray(), yaw: yaw + Math.atan2(e[1], e[0]), ...(Math.abs(scale - 1) > 1e-4 && { size: scale }), ...(paint && { paint }) });
      return;
    }
    this.random = rng([...kind].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) | 0);
    this.#paint = paint;
    this.item(kind, () => this.in(at, yaw, work, size));
    this.#paint = undefined;
    this.random = chance;
  }
  /** Things that belong to a puzzle stay where they are. */
  fixed(work: () => void) { const { things } = this; this.things = undefined; work(); this.things = things; }
  #paint?: Thing['paint'];
  #hard(name: MaterialName, at: V3, rot: V3, [x, y, z]: V3, round = false) {
    if (!this.hard || this.#trim || [x, y, z].sort((a, b) => b - a)[1] < 0.05) return;
    const m = rotation(rot).setPosition(...at).premultiply(this.#frame).premultiply(UP), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), f = (v: number) => Math.round(v * 1e4) / 1e4;
    // The shapes of the physics engine stand along y, those of this file along z.
    m.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).decompose(p, q, s);
    this.hard.push({ at: p.toArray().map(f) as V3, turn: q.toArray().map(f) as Hard['turn'], half: [x, z, y].map((v) => f((v * s.x) / 2)) as V3, m: this.#paint?.[name] ?? name, ...(round && { round }) });
  }

  add(m: MaterialName, g: THREE.BufferGeometry, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
    m = this.#paint?.[m] ?? m;
    g.applyMatrix4(rotation(rot).setPosition(...at)).applyMatrix4(this.#frame).applyMatrix4(UP);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
    if (this.#trim) g.userData.trim = true;
    if (!this.parts.has(m)) this.parts.set(m, []);
    this.parts.get(m)!.push(g);
    if (this.items) { if (this.#item) this.#item.parts.push(g); else this.items.push({ name: `${m} @ ${at.map((v) => v.toFixed(2))}`, parts: [g] }); }
  }

  box(m: MaterialName, at: V3, size: V3, { bevel = 0.004, round = 0, steps = round > 0.009 ? 2 : 1, rot = [0, 0, 0], solid = false }: Opts = {}) {
    const g = round && !this.detail && !(this.lean && round < 0.01) ? roundBox(size, round, this.lean ? Math.min(2, steps) : steps) : bevelBox(size, this.detail || (this.lean && round) ? 0 : bevel);
    if (m === 'cardboard' || m === 'boxWhite') dent(g, at, size);
    // Shift the texture per object, so that equal boxes do not look cloned.
    const uv = g.attributes.uv, du = at[0] + at[1] * 0.37, dv = at[2] + at[1];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv);
    this.add(m, g, at, rot);
    this.#hard(m, at, rot, size);
    if (solid) this.solid(at, size, rot[2]);
  }

  /** Invisible collider. */
  solid(at: V3, size: V3, yaw = 0) {
    const p = new THREE.Vector3(...at).applyMatrix4(this.#frame).applyMatrix4(UP);
    const frameYaw = Math.atan2(this.#frame.elements[1], this.#frame.elements[0]);
    this.solids.push({ center: p.toArray(), half: [size[0] / 2, size[2] / 2, size[1] / 2], yaw: yaw + frameYaw });
  }

  /** Invisible slope along y; `pitch` is the rotation around the x axis. */
  ramp(at: V3, size: V3, pitch: number) {
    this.solid(at, size);
    this.solids.at(-1)!.pitch = pitch;
  }

  /** Horizontal quad facing up, or facing down when `down` is set. */
  plane(m: MaterialName, [x, y, z]: V3, [w, d]: [number, number], down = false, phase?: [number, number]) {
    const g = new THREE.PlaneGeometry(w, d), uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) + x - (phase?.[0] ?? 0), phase && down ? p.getY(i) - y + phase[1] : p.getY(i) + y - (phase?.[1] ?? 0));
    this.add(m, g, [x, y, z], down ? [Math.PI, 0, 0] : [0, 0, 0]);
    if (!down) this.#hard(m, [x, y, z - 0.1], [0, 0, 0], [w, d, 0.2]);
  }

  /** Vertical quad; `yaw` 0 faces -y (south). */
  wall(m: MaterialName, at: V3, [w, h]: [number, number], yaw = 0) {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getY(i));
    this.add(m, g, at, [Math.PI / 2, 0, yaw]);
    this.#hard(m, at, [0, 0, yaw], [w, 0.02, h]);
  }

  cyl(m: MaterialName, at: V3, r: number, depth: number, { r2 = r, segs = 28, rot = [0, 0, 0], solid = false, open = false }: { r2?: number; segs?: number; rot?: V3; solid?: boolean; open?: boolean } = {}) {
    const g = new THREE.CylinderGeometry(r2, r, depth, this.segs(segs), 1, open).rotateX(Math.PI / 2), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * r, uv.getY(i) * depth);
    this.add(m, g, at, rot);
    this.#hard(m, at, rot, [2 * Math.max(r, r2), 2 * Math.max(r, r2), depth], true);
    if (solid) this.solid(at, [r * 1.8, r * 1.8, depth]);
  }

  /** Solid of revolution around the vertical axis from [radius, height] points. */
  lathe(m: MaterialName, at: V3, profile: [number, number][], segs = 40, rot: V3 = [0, 0, 0]) {
    if (this.lean) { let last = profile[0]; profile = profile.filter((p, i) => !i || i === profile.length - 1 || (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.0075 && Boolean(last = p))); }
    if (this.hard) {
      // A foot, a stem and a top are three cylinders: neighbours of nearly the same radius go together.
      const steps: [number, number, number][] = [];
      for (let i = 1; i < profile.length; i++) {
        const [r, z] = [Math.max(profile[i - 1][0], profile[i][0]), [profile[i - 1][1], profile[i][1]].sort((a, b) => a - b)], last = steps.at(-1);
        if (last && Math.abs(last[0] - r) < 0.35 * Math.max(last[0], r)) { last[0] = Math.max(last[0], r); last[1] = Math.min(last[1], z[0]); last[2] = Math.max(last[2], z[1]); } else steps.push([r, z[0], z[1]]);
      }
      for (const [r, lo, hi] of steps) if (hi - lo > 0.004) this.pose(at, rot, () => this.#hard(m, [0, 0, (lo + hi) / 2], [0, 0, 0], [2 * r, 2 * r, hi - lo], true));
    }
    this.add(m, new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), this.segs(segs, 8)).rotateX(Math.PI / 2), at, rot);
  }

  sphere(m: MaterialName, at: V3, r: number, scale: V3 = [1, 1, 1], segs = 20) {
    segs = this.segs(segs, 8);
    this.add(m, new THREE.SphereGeometry(r, segs, Math.ceil(segs / 2)).rotateX(Math.PI / 2).scale(...scale), at);
  }

  mesh(m: MaterialName, pos: number[], uv: number[], idx: number[], at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], nor: number[] | null = null, color?: number[]) {
    const g = geometry(pos, nor, uv, idx);
    if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    this.add(m, g, at, rot);
  }

  /** Vertical picture; `yaw` 0 faces -y, `tilt` turns it in its own plane. `flat` lays it on a horizontal surface. */
  label(id: string, at: V3, size: [number, number], yaw = 0, tilt = 0, flat = false) {
    const m = UP.clone().multiply(this.#frame).multiply(new THREE.Matrix4().makeTranslation(...at))
      .multiply(new THREE.Matrix4().makeRotationZ(yaw)).multiply(new THREE.Matrix4().makeRotationX(flat ? 0 : Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationZ(tilt));
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    m.decompose(p, q, s);
    this.labels.push({ id, position: p.toArray(), quaternion: q.toArray() as Label['quaternion'], size });
  }

  anchor(name: string, at: V3) {
    this.anchors[name] = new THREE.Vector3(...at).applyMatrix4(this.#frame).applyMatrix4(UP).toArray();
  }

  /** One geometry per material. */
  merged(): Map<MaterialName, THREE.BufferGeometry> {
    const out = new Map<MaterialName, THREE.BufferGeometry>();
    for (const [name, list] of this.parts) out.set(name, list.length === 1 ? list[0] : mergeGeometries(list)!);
    return out;
  }
}
