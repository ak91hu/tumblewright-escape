import * as THREE from 'three/webgpu';
import { float, length, smoothstep, uv } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { extent, LOOSE, SWEPT, type MaterialName, type Piece, type Stuff, type Thing } from '@tumblewright/scene';
import { bakedUrl, unpack } from './baked';
import { material, type Place } from './materials';
import { prepare } from './parts';

type N = any;
/** The size of every batch is the same: it is written into the shader, and one program then serves all of them. */
const CAPACITY = 32;
/** Metres per metre of size at which the simpler model takes over. */
const FAR = 5.5;

export interface Asset { parts: Map<string, [MaterialName, THREE.BufferGeometry][]>; pieces: Map<string, THREE.BufferGeometry>; table: Record<string, Piece[]> }
let asset: Promise<Asset> | undefined;
/** Models of everything that can be moved, and the pieces that it breaks into (tools/assets/loose.mjs). */
export function loadLoose(): Promise<Asset> {
  asset ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(bakedUrl('loose.glb')).then(({ scene }) => {
    const parts: Asset['parts'] = new Map(), pieces: Asset['pieces'] = new Map();
    for (const o of scene.children as THREE.Mesh[]) {
      // The loader drops the slashes of a name; the original is kept beside it.
      const [kind, level, a] = (o.userData.name as string ?? o.name).split('/');
      if (level === 'piece') pieces.set(`${kind}/${a}`, o.geometry);
      else { const key = `${kind}/${level}`; if (!parts.has(key)) parts.set(key, []); parts.get(key)!.push([a as MaterialName, o.geometry]); }
    }
    return { parts, pieces, table: scene.userData.pieces as Asset['table'] };
  });
  asset.catch(() => { asset = undefined; });
  return asset;
}

interface Member { kind: string; size: number; matrix: THREE.Matrix4; at: THREE.Vector3; turn: THREE.Quaternion; shown: boolean; level: number; batch: Batch; radius: number }
interface Batch { key: string; members: Member[]; levels: THREE.InstancedMesh[][]; dirty: boolean }
const ONE = new THREE.Vector3(), paintKey = (kind: string, paint?: Thing['paint']) => `${kind}|${Object.entries(paint ?? {}).join()}`;

/** The things of one room, drawn with one mesh for each kind, material and level of detail. */
export class Belongings {
  group = new THREE.Group();
  shards: Shards;
  readonly things: Thing[];
  #asset: Asset; #place: Place; #layer?: (small: boolean) => number; #skip: number;
  #members: Member[] = [];
  #batches: Batch[] = [];
  #eye = new THREE.Vector3(1e6, 0, 0);
  #ground: THREE.InstancedMesh;
  #broad: Member[] = [];

  constructor(asset: Asset, things: Thing[], place: Place, skip: number, layer?: (small: boolean) => number) {
    this.#asset = asset; this.#place = place; this.#skip = skip; this.#layer = layer; this.things = things;
    // Neighbours share a batch, so that a room behind the player is not drawn.
    const order = things.map((_, i) => i).sort((a, b) => things[a].at[2] - things[b].at[2]), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const i of order) { const t = things[i]; this.#members[i] = this.#join(t.kind, new THREE.Vector3(...t.at), turn.setFromAxisAngle(up, t.yaw), t.size, t.paint); }
    for (const [kind, paint] of new Map(things.map((t) => [paintKey(t.kind, t.paint), [LOOSE[t.kind].rest, t.paint] as const])).values()) if (kind) this.#batch(kind, paint);
    this.#broad = this.#members.filter((m) => m.radius > 0.2);
    this.shards = new Shards(asset, place, new Set(things.flatMap((t) => (LOOSE[t.kind].brittle ?? []).map((m) => t.paint?.[m] ?? m))));
    const shade = new THREE.MeshBasicNodeMaterial({ color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    shade.opacityNode = smoothstep(1, 0.1, length((uv() as N).sub(0.5).mul(2))).mul(float(0.5));
    this.#ground = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade, Math.max(8, this.#broad.length + 12));
    this.#ground.name = 'contact';
    this.#ground.frustumCulled = false;
    this.#ground.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.#ground, this.shards.group);
    if (layer) for (const o of [this.#ground, ...this.shards.group.children]) o.layers.set(layer(false));
  }

  #batch(kind: string, paint?: Thing['paint']): Batch {
    const key = paintKey(kind, paint), open = this.#batches.find((b) => b.key === key && b.members.length < CAPACITY);
    if (open) return open;
    const small = Math.max(...extent(LOOSE[kind])) < 0.45, levels = [0, 1].slice(this.#skip).map((level) => this.#asset.parts.get(`${kind}/${level}`)!.map(([m, g]) => {
      const name = paint?.[m] ?? m, mesh = new THREE.InstancedMesh(g, undefined, CAPACITY);
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (this.#layer) mesh.layers.set(this.#layer(small));
      this.group.add(prepare(mesh, name, material(name, this.#place)));
      return mesh;
    }));
    const batch: Batch = { key, members: [], levels, dirty: true };
    this.#batches.push(batch);
    return batch;
  }
  #join(kind: string, at: THREE.Vector3, turn: THREE.Quaternion, size = 1, paint?: Thing['paint']): Member {
    const batch = this.#batch(kind, paint), m: Member = { kind, size, at: at.clone(), turn: turn.clone(), matrix: new THREE.Matrix4().compose(at, turn, ONE.setScalar(size)), shown: true, level: -1, batch, radius: (Math.max(...extent(LOOSE[kind])) / 2) * size };
    batch.members.push(m);
    batch.dirty = true;
    return m;
  }
  /** Something new, such as the plant without its pot; returns its number. */
  add(kind: string, at: THREE.Vector3, turn: THREE.Quaternion, size?: number, paint?: Thing['paint']): number {
    const m = this.#join(kind, at, turn, size, paint);
    if (m.radius > 0.2) this.#broad.push(m);
    return this.#members.push(m) - 1;
  }
  move(i: number, at: THREE.Vector3, turn: THREE.Quaternion) {
    const m = this.#members[i];
    m.at.copy(at); m.turn.copy(turn);
    m.matrix.compose(at, turn, ONE.setScalar(m.size));
    m.shown = m.batch.dirty = true;
  }
  hide(i: number) { const m = this.#members[i]; if (m.shown) { m.shown = false; m.batch.dirty = true; } }
  /** Everything back in its first place. */
  reset() {
    const turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    this.#members.forEach((_, i) => { const t = this.things[i]; if (t) this.move(i, new THREE.Vector3(...t.at), turn.setFromAxisAngle(up, t.yaw)); else this.hide(i); });
    this.shards.clear();
  }

  /** Writes what has moved and chooses the levels of detail. Returns whether the shadows are out of date. */
  update(eye: THREE.Vector3): boolean {
    const far = this.#eye.distanceToSquared(eye) > 0.09;
    let changed = this.shards.update();
    if (!far && !changed && !this.#batches.some((b) => b.dirty)) return false;
    if (far) this.#eye.copy(eye);
    let shade = false;
    for (const b of this.#batches) {
      if (far && b.levels.length > 1) for (const m of b.members) { const d = m.at.distanceTo(eye), limit = 1.2 + FAR * m.radius * 2, level = d > limit * (m.level === 1 ? 0.88 : 1) ? 1 : 0; if (level !== m.level) { m.level = level; b.dirty = true; } }
      if (!b.dirty) continue;
      b.dirty = false;
      changed = shade = true;
      b.levels.forEach((meshes, level) => {
        const mine = b.members.filter((m) => m.shown && (b.levels.length < 2 || Math.max(0, m.level) === level));
        for (const mesh of meshes) {
          mine.forEach((m, i) => mesh.setMatrixAt(i, m.matrix));
          mesh.count = mine.length;
          mesh.visible = mine.length > 0;
          mesh.instanceMatrix.needsUpdate = true;
          if (mine.length) mesh.computeBoundingSphere();
        }
      });
    }
    if (shade) this.#darken();
    return changed;
  }
  /** The floor is darker right below a thing. What flies has no such shade. */
  #darken() {
    let n = 0;
    const box = new THREE.Box3(), at = new THREE.Vector3(), size = new THREE.Vector3(), m4 = new THREE.Matrix4(), flat = new THREE.Quaternion();
    for (const m of this.#broad) {
      if (!m.shown || n >= this.#ground.instanceMatrix.count) continue;
      const [w, d, h] = extent(LOOSE[m.kind]);
      box.min.set(-w / 2, 0, -d / 2); box.max.set(w / 2, h, d / 2);
      box.applyMatrix4(m.matrix);
      box.getCenter(at); box.getSize(size);
      at.y = box.min.y + 0.004;
      // Lying on its side a thing touches the floor along a line only.
      this.#ground.setMatrixAt(n++, m4.compose(at, flat, size.set(size.x * 1.35, 1, size.z * 1.35)));
    }
    this.#ground.count = n;
    this.#ground.instanceMatrix.needsUpdate = true;
  }
  /** Lets the compiler meet every material once. */
  all() { for (const b of this.#batches) { b.dirty = true; for (const mesh of b.levels.flat()) mesh.visible = true; } }
}

interface Slot { mesh: THREE.Mesh; from: number; count: number; first: number; length: number; geometry: THREE.BufferGeometry }
export interface Shard { kind: string; index: number; at: THREE.Vector3; turn: THREE.Quaternion; size: number; paint?: Thing['paint'] }
const VERTICES = 9000, INDICES = 27000;
/** The pieces of broken things: one mesh for each material, filled round and round. What is written over is gone. */
class Shards {
  group = new THREE.Group();
  #asset: Asset;
  #slots = new Map<Shard, Slot>();
  #meshes = new Map<string, { mesh: THREE.Mesh; vertex: number; index: number; most: number }>();
  #changed = false;
  #m = new THREE.Matrix4(); #n = new THREE.Matrix3();
  constructor(asset: Asset, place: Place, names: Set<MaterialName>) {
    this.#asset = asset;
    for (const name of names) {
      const g = new THREE.BufferGeometry();
      for (const [key, k] of [['position', 3], ['normal', 3], ['uv', 2]] as const) g.setAttribute(key, new THREE.BufferAttribute(new Float32Array(VERTICES * k), k).setUsage(THREE.DynamicDrawUsage));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(INDICES), 1).setUsage(THREE.DynamicDrawUsage));
      g.setDrawRange(0, 0);
      const m = material(name, place), mesh = prepare(new THREE.Mesh(g, m), name, m);
      mesh.frustumCulled = false;
      this.#meshes.set(name, { mesh, vertex: 0, index: 0, most: 0 });
      this.group.add(mesh);
    }
  }
  /** Shows a piece at its place, a new one or one that has moved. */
  place(s: Shard) {
    const slot = this.#slots.get(s) ?? this.#fill(s);
    if (!slot) return;
    const { position: p, normal: n } = slot.mesh.geometry.attributes as Record<string, THREE.BufferAttribute>, { position: from, normal } = slot.geometry.attributes, e = this.#m.compose(s.at, s.turn, ONE.setScalar(s.size)).elements, f = this.#n.setFromMatrix4(this.#m).elements;
    for (let i = 0; i < slot.count; i++) {
      const x = from.getX(i), y = from.getY(i), z = from.getZ(i), u = normal.getX(i), v = normal.getY(i), w = normal.getZ(i), k = slot.from + i;
      p.setXYZ(k, e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      n.setXYZ(k, f[0] * u + f[3] * v + f[6] * w, f[1] * u + f[4] * v + f[7] * w, f[2] * u + f[5] * v + f[8] * w);
    }
    for (const a of [p, n]) { a.addUpdateRange(slot.from * 3, slot.count * 3); a.needsUpdate = true; }
    this.#changed = true;
  }
  #fill(s: Shard): Slot | undefined {
    const own = LOOSE[s.kind].brittle![0], home = this.#meshes.get(s.paint?.[own] ?? own), geometry = this.#asset.pieces.get(`${s.kind}/${s.index}`);
    if (!home || !geometry) return undefined;
    const count = geometry.attributes.position.count, length = geometry.index!.count, { index, attributes } = home.mesh.geometry, at = attributes.uv as THREE.BufferAttribute;
    if (home.vertex + count > VERTICES || home.index + length > INDICES) home.vertex = home.index = 0;
    const slot: Slot = { mesh: home.mesh, from: home.vertex, count, first: home.index, length, geometry };
    for (const [other, o] of this.#slots) if (o.mesh === slot.mesh && ((o.from < slot.from + count && slot.from < o.from + o.count) || (o.first < slot.first + length && slot.first < o.first + o.length))) this.remove(other);
    for (let i = 0; i < count; i++) at.setXY(slot.from + i, geometry.attributes.uv.getX(i), geometry.attributes.uv.getY(i));
    for (let i = 0; i < length; i++) index!.setX(slot.first + i, slot.from + geometry.index!.getX(i));
    home.vertex += count; home.index += length;
    home.most = Math.max(home.most, home.index);
    home.mesh.geometry.setDrawRange(0, home.most);
    at.needsUpdate = index!.needsUpdate = true;
    this.#slots.set(s, slot);
    return slot;
  }
  remove(s: Shard) {
    const slot = this.#slots.get(s);
    if (!slot) return;
    for (let i = 0; i < slot.length; i++) slot.mesh.geometry.index!.setX(slot.first + i, 0);
    slot.mesh.geometry.index!.needsUpdate = true;
    this.#slots.delete(s);
    this.#changed = true;
  }
  /** Removes what is no longer in the list. */
  keep(list: Iterable<Shard>) { const all = new Set(list); for (const s of Array.from(this.#slots.keys())) if (!all.has(s)) this.remove(s); }
  clear() { this.keep([]); }
  update() { const c = this.#changed; this.#changed = false; return c; }
}

interface Track { from: number; n: number; at: number; gone?: number }
type Fresh = Track & { kind: string; size?: number; paint?: Thing['paint'] };
/** Time, place, speed, kind, what it is made of, what it hit, mass, and whether it broke. */
export type Heard = [number, number, number, number, number, string, Stuff, Stuff, number, 0 | 1];
/** What the flood has done to the office, computed by tools/assets/swept.mjs. */
export class Swept {
  things: (Track & { i: number })[]; rests: Fresh[]; pieces: (Fresh & { index: number })[]; impacts: Heard[];
  #data: Int16Array;
  #rests: number[] = []; #shards: Shard[] = [];
  #at = -2;
  /** The physics has taken over; the recording no longer moves anything until it starts anew. */
  handed = false;
  constructor(meta: Pick<Swept, 'things' | 'rests' | 'pieces' | 'impacts'>, words: Uint16Array) {
    ({ things: this.things, rests: this.rests, pieces: this.pieces, impacts: this.impacts } = meta);
    // Every frame is the difference to the one before.
    this.#data = Int16Array.from(words);
    for (const { at, n } of (this.things as Track[]).concat(this.rests, this.pieces)) for (let k = 7; k < n * 7; k++) this.#data[at * 7 + k] += this.#data[at * 7 + k - 7];
  }
  static async load() {
    const [meta, words] = await Promise.all([fetch(bakedUrl('burst.swept.json')).then((r) => r.json()), unpack('burst.swept.pack')]);
    return new Swept(meta, words);
  }
  #p = new THREE.Vector3(); #q = new THREE.Quaternion(); #r = new THREE.Quaternion(); #s = new THREE.Vector3();
  /** Place and turn at a time; frames before the first and after the last hold still. */
  #pose({ from, n, at }: Track, f: number) {
    const k = THREE.MathUtils.clamp(f - from, 0, n - 1), i = Math.floor(k), j = Math.min(i + 1, n - 1), d = this.#data, read = (o: number, p: THREE.Vector3, q: THREE.Quaternion) => { p.set(d[o] / 1000, d[o + 1] / 1000, d[o + 2] / 1000); q.set(d[o + 3], d[o + 4], d[o + 5], d[o + 6]).normalize(); };
    read((at + i) * 7, this.#p, this.#q);
    if (j !== i) { read((at + j) * 7, this.#s, this.#r); this.#p.lerp(this.#s, k - i); this.#q.slerp(this.#r, k - i); }
    return [this.#p, this.#q] as const;
  }
  /** Shows the office `t` seconds after the door gave way. */
  update(t: number, b: Belongings) {
    const f = Math.min(t, SWEPT.seconds) / SWEPT.step;
    if (t < 0) this.handed = false;
    if (f === this.#at || this.handed) return;
    this.#at = f;
    if (!this.#shards.length) {
      this.#rests = this.rests.map((r) => b.add(r.kind, ...this.#pose(r, 0), r.size, r.paint));
      this.#shards = this.pieces.map((p) => ({ kind: p.kind, index: p.index, size: p.size ?? 1, paint: p.paint, at: new THREE.Vector3(), turn: new THREE.Quaternion() }));
    }
    for (const e of this.things) if (e.gone !== undefined && f >= e.gone) b.hide(e.i); else b.move(e.i, ...this.#pose(e, f));
    this.rests.forEach((e, k) => { if (f < e.from || (e.gone !== undefined && f >= e.gone)) b.hide(this.#rests[k]); else b.move(this.#rests[k], ...this.#pose(e, f)); });
    this.pieces.forEach((e, k) => { const s = this.#shards[k]; if (f < e.from) b.shards.remove(s); else { const [p, q] = this.#pose(e, f); s.at.copy(p); s.turn.copy(q); b.shards.place(s); } });
  }
  /** Hands everything over as it is now: number in the room, place and speed of what is whole. */
  end(): { index: number; gone: boolean; at: THREE.Vector3; turn: THREE.Quaternion; speed: THREE.Vector3; fresh?: Fresh }[] {
    const f = this.#at, of = (e: Track) => {
      const next = this.#pose(e, f + 1)[0].clone(), [p, q] = this.#pose(e, f);
      return { gone: e.gone !== undefined && f >= e.gone, at: p.clone(), turn: q.clone(), speed: next.sub(p).divideScalar(SWEPT.step) };
    };
    this.handed = true;
    return [...this.things.map((e) => ({ index: e.i, ...of(e) })), ...this.rests.map((e, k) => ({ index: this.#rests[k], fresh: e, ...of(e) }))];
  }
  /** The pieces that lie or fly about now. */
  get shards() { return this.#shards.filter((_, k) => this.#at >= this.pieces[k].from); }
}
