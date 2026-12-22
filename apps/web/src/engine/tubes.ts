import * as THREE from 'three/webgpu';
import { Builder, CARRIER, carrier, DISPATCH, laneBack, laneOut, rng, STATION, toWorld, TRAY, type MaterialName, type V3 } from '@tumblewright/scene';
import { lit, material, PLACES, rooms } from './materials';
import { prepare } from './parts';
import { light, type Signal } from './sorter';
import { useSettings } from '../settings';

export interface Run { lane: 0 | 1 | 2; /** Whether the station keeps the carrier; otherwise it comes back into the tray. */ ok: boolean }
interface Ride extends Run { start: number; sent: boolean; there: boolean; rest: V3; turn: number }

/** Seconds: to the station, in front of its flap, back again, the last drop, and at most between two carriers. */
const OUT = 1.7, WAIT = 0.25, BACK = 1.2, DROP = 0.28, GAP = 0.55, MOST = 12;
const BANDS = [0x2fbf6a, 0xe59a1c, 0x3f7fe0];

/** A way of given corners, by its length. */
class Way {
  #points: THREE.Vector3[];
  #at: number[] = [0];
  constructor(points: V3[]) { this.#points = points.map((p) => new THREE.Vector3(...toWorld(p))); this.#points.forEach((p, i) => { if (i) this.#at.push(this.#at[i - 1] + p.distanceTo(this.#points[i - 1])); }); }
  /** Puts a carrier at a share of the way, in line with the tube. */
  place(o: THREE.Object3D, share: number) {
    const d = share * this.#at.at(-1)!, i = Math.min(this.#points.length - 1, Math.max(1, this.#at.findIndex((v) => v >= d))), [p, q] = [this.#points[i - 1], this.#points[i]];
    o.position.lerpVectors(p, q, (d - this.#at[i - 1]) / (this.#at[i] - this.#at[i - 1] || 1));
    o.quaternion.setFromUnitVectors(LIE, new THREE.Vector3().subVectors(q, p).normalize());
  }
}
const LIE = new THREE.Vector3(1, 0, 0);

/** The moving parts of the pneumatic post: carriers, the lamps of the stations and the three lamps beside the counter. */
export class Tubes {
  group = new THREE.Group();
  /** Carrier `i` of the run leaves the sender. */
  onSend?: (i: number) => void;
  /** Carrier `i` reaches its station; with `ok` false it goes back from there. */
  onArrive?: (i: number, ok: boolean) => void;
  running = false;
  speed = 1;
  #out = [0, 1, 2].map((k) => new Way(laneOut(k)));
  #back = [0, 1, 2].map((k) => new Way(laneBack(k)));
  #pieces: THREE.InstancedMesh[];
  #lamps: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardNodeMaterial>[];
  /** One lamp for every station: seconds that it still shines. */
  #lenses: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardNodeMaterial>; left: number; since: number }[];
  #rides: Ride[] = [];
  #time = 0;
  #done?: () => void;
  #body = new THREE.Object3D();

  constructor(signal: V3) {
    this.group.position.y = DISPATCH.z;
    const b = new Builder();
    carrier(b, [0, 0, 0], [0, 0, 0], 'ceramic');
    this.#pieces = [...b.merged()].map(([name, g]) => {
      const mesh = prepare(new THREE.InstancedMesh(g, undefined, MOST), name, material(name as MaterialName, PLACES.dispatch)) as THREE.InstancedMesh;
      // Only the band has a colour of its own.
      if (name === 'ceramic') for (let i = 0; i < MOST; i++) mesh.setColorAt(i, new THREE.Color(BANDS[i % 3]));
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    });
    const lens = (r: number, [x, y, z]: V3) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).rotateX(Math.PI / 2), lit(new THREE.MeshStandardNodeMaterial({ roughness: 0.2 }), rooms.dispatch));
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      return mesh;
    };
    this.#lamps = [0, 1, 2].map((i) => lens(0.029, [signal[0], signal[1] - DISPATCH.z + 0.09 - i * 0.09, signal[2]]));
    this.#lenses = STATION.x.map((x) => ({ mesh: lens(0.0255, toWorld([x + 0.35, STATION.y - STATION.d / 2 - 0.004, STATION.h - 0.115])), left: 0, since: 9 }));
    for (const l of this.#lenses) this.#shine(l, undefined);
    this.signal('off');
    this.#place();
  }

  signal(s: Signal) { light(this.#lamps, s); }
  #shine(l: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardNodeMaterial>; left: number; since: number }, ok?: boolean) {
    const { color, emissive } = l.mesh.material;
    // A lamp never changes more than twice in a second, and less often for those who asked for calm.
    if (ok !== undefined && l.since < (useSettings.getState().reduceMotion ? 1.4 : 0.5)) { l.left = Math.max(l.left, 0.6); return; }
    l.since = 0;
    l.left = ok === undefined ? 0 : 0.9;
    emissive.setHex(ok === false ? 0xff3b2a : 0x35d67e);
    color.copy(emissive).multiplyScalar(ok === undefined ? 0.12 : 0.5);
    l.mesh.material.emissiveIntensity = ok === undefined ? 0 : 3;
  }

  /** Shoots carriers through the tubes, one after the other. Twelve take less than nine seconds. Also resolves when somebody stops the run. */
  play(run: Run[]): Promise<void> {
    this.stop();
    const gap = Math.min(GAP, 5.2 / Math.max(1, run.length - 1)), kept = [0, 0, 0], r = rng(run.length * 31 + 5);
    let refused = 0;
    this.#rides = run.slice(0, MOST).map(({ lane, ok }, i) => {
      const k = ok ? kept[lane]++ : refused++, row = Math.floor(k / (ok ? 6 : 8)) * 2 * CARRIER.r, turn = (r() - 0.5) * 0.1;
      const rest: V3 = ok ? [STATION.x[lane] + (k % 2 ? 0.16 : -0.16), STATION.y - 0.012 - 0.115 + (Math.floor(k / 2) % 3) * 0.112, STATION.floor + CARRIER.r + row] : [TRAY.x - 0.156 + (k % 4) * 0.104, TRAY.y + (Math.floor(k / 4) % 2 ? 0.098 : -0.098), TRAY.z + 0.003 + CARRIER.r + row];
      return { lane, ok, start: i * gap, sent: false, there: false, rest, turn: ok ? turn : Math.PI / 2 };
    });
    const band = this.#pieces.find((m) => m.instanceColor);
    if (band) { this.#rides.forEach(({ lane }, i) => band.setColorAt(i, new THREE.Color(BANDS[lane]))); band.instanceColor!.needsUpdate = true; }
    this.#time = 0;
    this.running = true;
    this.signal('run');
    this.#place();
    return new Promise((done) => { this.#done = done; });
  }
  /** Ends a run at once. What has arrived stays where it is. */
  stop() {
    if (!this.running) return;
    this.#rides = this.#rides.filter((r) => this.#time > r.start + this.#length(r));
    this.#place();
    this.#finish();
  }
  /** Empties the stations and the tray. */
  clear() { this.stop(); this.#rides = []; this.#place(); }
  #finish() { const done = this.#done; this.#done = undefined; this.running = false; done?.(); }
  #length({ ok }: Run) { return OUT + DROP + (ok ? 0 : WAIT + BACK); }

  /** Returns whether anything moves. The world calls it in every frame. */
  update(dt: number): boolean {
    for (const l of this.#lenses) { l.since += dt; if (l.left > 0 && (l.left -= dt) <= 0) this.#shine(l); }
    if (!this.running) return false;
    this.#time += dt * this.speed;
    this.#rides.forEach((r, i) => {
      const t = this.#time - r.start;
      if (!r.sent && t >= 0) { r.sent = true; this.onSend?.(i); }
      if (!r.there && t >= OUT) { r.there = true; this.#shine(this.#lenses[r.lane], r.ok); this.onArrive?.(i, r.ok); }
    });
    this.#place();
    if (this.#rides.every((r) => this.#time > r.start + this.#length(r))) this.#finish();
    return true;
  }
  #place() {
    const o = this.#body, { smoothstep, clamp } = THREE.MathUtils, flat = new THREE.Quaternion();
    for (let i = 0; i < MOST; i++) {
      const r = this.#rides[i], t = r ? this.#time - r.start : -1;
      o.scale.setScalar(t > 0 ? 1 : 0);
      if (r && t > 0) {
        const home = r.ok ? this.#out[r.lane] : this.#back[r.lane], way = r.ok ? t - OUT : t - OUT - WAIT - BACK;
        // The air takes hold of it quickly and a cushion slows it down in front of the station.
        if (t < OUT) this.#out[r.lane].place(o, 0.25 * smoothstep(t / OUT, 0, 1) + 0.75 * (t / OUT));
        else if (!r.ok && t < OUT + WAIT) this.#out[r.lane].place(o, 1);
        else if (way < 0) this.#back[r.lane].place(o, smoothstep(t - OUT - WAIT, 0, BACK));
        else {
          home.place(o, 1);
          const k = clamp(way / DROP, 0, 1);
          o.position.lerp(new THREE.Vector3(...toWorld(r.rest)), k * k);
          o.quaternion.slerp(flat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r.turn), Math.min(1, k * 1.4));
        }
      }
      o.updateMatrix();
      for (const m of this.#pieces) m.setMatrixAt(i, o.matrix);
    }
    for (const m of this.#pieces) m.instanceMatrix.needsUpdate = true;
  }
}
