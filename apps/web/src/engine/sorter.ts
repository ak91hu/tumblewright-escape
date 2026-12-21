import * as THREE from 'three/webgpu';
import { BOX, H, hash, judge, random, STICKERS, STRIP, W, type Model, type Parcel, type Verdict } from '@tumblewright/classifier';
import { BELT, CHUTES, DIVERTER, PARCEL, toWorld, TUNNEL, type V3 } from '@tumblewright/scene';
import { lit, PLACES, rooms } from './materials';
import { drawSticker } from './parcel-art';
import { part } from './parts';

export type Signal = 'off' | 'run' | 'ok' | 'bad';
interface Ride { parcel: Parcel; verdict: Verdict; group: THREE.Group; mat: THREE.Object3D; /** Metres that it has moved along the belt. */ way: number; seen: boolean; /** Seconds since it left the belt. */ off: number; landed: boolean; rest: THREE.Vector3; turn: number }

const SPEED = 0.62, GAP = 1.02, RIDGE = 0.29, CAMERA = (TUNNEL.x0 + TUNNEL.x1) / 2, START = BELT.x0 - 0.35, PX = PARCEL.w / BOX[2];
const LAMPS: Record<Exclude<Signal, 'off'>, [number, number]> = { run: [0xffa522, 1], ok: [0x35d67e, 2], bad: [0xff3b2a, 0] };

/** The moving parts of the sorting machine: belt, arm, signal lamp and the parcels that ride through it. */
export class Sorter {
  group = new THREE.Group();
  /** Called when a parcel is under the camera. */
  onSeen?: (parcel: Parcel, verdict: Verdict, n: number) => void;
  onPush?: () => void;
  onLand?: (at: V3, right: boolean) => void;
  running = false;
  speed = 1;
  #ridges: THREE.Group;
  #plate: THREE.Group;
  #lamps: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardNodeMaterial>[];
  #stickers: Record<Parcel['mark'], THREE.Material>;
  #quad = new THREE.PlaneGeometry(PX * STICKERS.left[2] * 0.94, PX * STICKERS.left[3] * 0.94);
  #rides: Ride[] = [];
  #push = 0;
  #done?: (finished: boolean) => void;
  #belt = 0;
  #flow = 0;

  constructor(signal: V3) {
    const place = PLACES.sorting, len = BELT.x1 - BELT.x0, cx = (BELT.x0 + BELT.x1) / 2;
    this.group.add(part((b) => b.box('rubber', [cx, BELT.y, BELT.z - 0.012], [len, BELT.w - 0.03, 0.016], { bevel: 0 }), place));
    // Low ribs across the belt show that it runs.
    this.#ridges = part((b) => { for (let x = BELT.x0; x < BELT.x1 - RIDGE; x += RIDGE) b.box('anthracite', [x, BELT.y, BELT.z - 0.0025], [0.012, BELT.w - 0.05, 0.005], { bevel: 0.0015 }); }, place);
    this.#plate = part((b) => { b.box('guardYellow', [0, 0, 0.1], [0.44, 0.022, 0.13], { bevel: 0.004 }); b.box('foam', [0, 0.014, 0.1], [0.42, 0.012, 0.11], { bevel: 0.003 }); for (const s of [-1, 1]) b.cyl('chrome', [s * 0.12, -0.36, 0.1], 0.011, 0.7, { segs: 14, rot: [Math.PI / 2, 0, 0] }); }, place);
    this.group.add(this.#ridges, this.#plate, part((b) => {
      const y = DIVERTER.y - 0.2;
      b.box('anthracite', [DIVERTER.x, y, BELT.z + 0.1], [0.36, 0.26, 0.1], { bevel: 0.008 });
      b.box('guardYellow', [DIVERTER.x, y, BELT.z + 0.156], [0.3, 0.2, 0.012], { bevel: 0.003 });
      for (const s of [-1, 1]) b.box('anthracite', [DIVERTER.x + s * 0.14, y + 0.1, BELT.z - 0.03], [0.04, 0.05, 0.18], { bevel: 0.003 });
    }, place));
    this.#lamps = [0, 1, 2].map((i) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.055, 28), lit(new THREE.MeshStandardNodeMaterial({ roughness: 0.25 }), rooms.sorting));
      m.position.set(signal[0], signal[1] + (2 - i) * 0.06, signal[2]);
      this.group.add(m);
      return m;
    });
    const sticker = (mark: Parcel['mark']) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      drawSticker(canvas.getContext('2d')!, mark, 0, 0, 256, 256);
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return lit(new THREE.MeshStandardNodeMaterial({ map: t, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), rooms.sorting);
    };
    this.#stickers = { glass: sticker('glass'), weight: sticker('weight') };
    this.signal('off');
    this.#pose();
  }

  signal(s: Signal) {
    this.#lamps.forEach((lamp, i) => {
      const [color, at] = Object.values(LAMPS).find(([, k]) => k === i)!, on = s !== 'off' && LAMPS[s][1] === at;
      lamp.material.color.setHex(color).multiplyScalar(on ? 0.5 : 0.22);
      lamp.material.emissive.setHex(color);
      lamp.material.emissiveIntensity = on ? 3.2 : 0;
    });
  }

  #parcel(p: Parcel): { group: THREE.Group; mat: THREE.Object3D } {
    const { w, d, h } = PARCEL, place = PLACES.sorting, r = random(hash(`ride${p.seed}`)), at = (x: number, y: number): [number, number] => [(x - BOX[0] - BOX[2] / 2) * PX, -(y - BOX[1] - BOX[3] / 2) * PX];
    const group = part((b) => {
      const card = p.card === 'brown' ? 'cardboard' : 'boxWhite', tape = p.tape === 'red' ? 'tapeRed' : 'tapeBlue', width = STRIP[3] * PX;
      b.box(card, [0, 0, h / 2], [w, d, h], { bevel: 0.005 });
      b.box(tape, [0, 0, h + 0.0005], [w * 0.998, width, 0.0014], { bevel: 0 });
      for (const s of [-1, 1]) b.box(tape, [s * (w / 2 + 0.0004), 0, h - 0.045], [0.0012, width, 0.09], { bevel: 0 });
      b.box('paper', [...at(15.5, 11.5), h + 0.0004], [7 * PX, 3 * PX, 0.001], { bevel: 0 });
      for (let k = 0; k < 4; k++) b.box('anthracite', [...at(14 + r() * 1.2, 10.6 + k * 0.6), h + 0.0011], [(2 + r() * 2.4) * PX, 0.2 * PX, 0.0006], { bevel: 0 });
    }, place), [x, y, sw, sh] = STICKERS[p.spot], sticker = new THREE.Mesh(this.#quad, this.#stickers[p.mark]), [sx, sy] = at(x + sw / 2, y + sh / 2);
    sticker.rotation.x = -Math.PI / 2;
    sticker.position.set(...toWorld([sx, sy, h + 0.0014]));
    sticker.receiveShadow = true;
    group.add(sticker);
    // The table under the parcel is a pad that stays on the belt.
    const mat = part((b) => b.box(p.mat === 'dark' ? 'foam' : 'plasticWhite', [0, 0, 0.004], [W * PX, H * PX, 0.006], { bevel: 0.002 }), place);
    return { group, mat };
  }

  /** Sends parcels through the machine. Resolves with false when somebody stops it. */
  play(parcels: Parcel[], model: Model): Promise<boolean> {
    this.stop();
    this.#clear();
    const count = { fragile: 0, sturdy: 0 };
    this.#rides = parcels.map((parcel, i) => {
      const verdict = judge(model, parcel), k = count[verdict.said]++, r = random(parcel.seed), layer = Math.floor(k / 2), side = k % 2 ? 1 : -1, made = this.#parcel(parcel);
      const { fragile: f, sturdy: s } = CHUTES, rest: V3 = verdict.said === 'fragile' ? [f.x + (r() - 0.5) * 0.16, f.y1 + 0.3 + side * 0.142, 0.116 + layer * (PARCEL.h + 0.003)] : [s.x1 + 0.36 + side * 0.146, BELT.y + (r() - 0.5) * 0.16, 0.342 + layer * (PARCEL.h + 0.003)];
      this.group.add(made.group, made.mat);
      return { parcel, verdict, ...made, way: -i * GAP, seen: false, off: -1, landed: false, rest: new THREE.Vector3(...toWorld(rest)), turn: verdict.said === 'fragile' ? (r() - 0.5) * 0.08 : Math.PI / 2 + (r() - 0.5) * 0.08 };
    });
    this.running = true;
    this.signal('run');
    this.#place();
    return new Promise((done) => { this.#done = done; });
  }
  stop() { if (!this.running) return; this.running = false; this.#finish(false); }
  #finish(finished: boolean) { const done = this.#done; this.#done = undefined; this.running = false; done?.(finished); }
  #clear() {
    for (const { group, mat } of this.#rides) for (const o of [group, mat]) { this.group.remove(o); o.traverse((m) => { if (m instanceof THREE.Mesh && m.geometry !== this.#quad) m.geometry.dispose(); }); }
    this.#rides = [];
  }

  /** Returns whether anything moves. */
  update(dt: number): boolean {
    dt *= this.speed;
    // The belt takes a moment to start and to stop.
    this.#flow += ((this.running ? 1 : 0) - this.#flow) * (1 - Math.exp(-dt * 3.2));
    if (!this.running && this.#flow < 0.01 && this.#push === 0) return false;
    const step = SPEED * this.#flow * dt;
    this.#belt = (this.#belt + step) % RIDGE;
    this.#push = Math.max(0, this.#push - dt / 0.8);
    this.#rides.forEach((r, i) => {
      r.way += step;
      const x = START + r.way;
      if (!r.seen && x >= CAMERA) { r.seen = true; this.onSeen?.(r.parcel, r.verdict, i + 1); }
      if (r.off < 0 && x >= (r.verdict.said === 'fragile' ? DIVERTER.x - 0.06 : BELT.x1 - 0.1)) { r.off = 0; if (r.verdict.said === 'fragile') { this.#push = 1; this.onPush?.(); } }
      else if (r.off >= 0 && !r.landed) { r.off += dt; if (r.off >= 1.25) { r.landed = true; this.onLand?.([r.rest.x, -r.rest.z, r.rest.y], r.verdict.right); } }
    });
    this.#pose();
    this.#place();
    if (this.running && this.#rides.length && this.#rides.every((r) => r.landed)) this.#finish(true);
    return true;
  }
  #pose() {
    this.#ridges.position.x = this.#belt;
    // Out quickly, back slowly.
    const t = 1 - this.#push, out = this.#push === 0 ? 0 : t < 0.35 ? THREE.MathUtils.smoothstep(t, 0, 0.35) : 1 - THREE.MathUtils.smoothstep(t, 0.45, 1);
    this.#plate.position.set(...toWorld([DIVERTER.x, DIVERTER.y + out * 0.42, BELT.z - 0.02]));
  }
  #place() {
    for (const r of this.#rides) {
      const x = START + r.way, { group: g, mat } = r, f = r.verdict.said === 'fragile';
      mat.visible = x > BELT.x0 - 0.1 && x < BELT.x1 - 0.2;
      mat.position.set(...toWorld([x, BELT.y, BELT.z - 0.001]));
      g.visible = x > BELT.x0 - 0.1;
      if (r.off < 0) { g.position.set(...toWorld([x, BELT.y, BELT.z + 0.0065])); g.rotation.set(0, 0, 0); continue; }
      // Off the belt, down the slide, and into the bin.
      const t = Math.min(1, r.off / 1.25), slide = THREE.MathUtils.smoothstep(t, 0, 0.72), drop = THREE.MathUtils.clamp((t - 0.68) / 0.32, 0, 1), { fragile: a, sturdy: s } = CHUTES;
      const from = toWorld([f ? DIVERTER.x : BELT.x1 - 0.1, BELT.y, BELT.z + 0.0065]), to = toWorld(f ? [DIVERTER.x, a.y1 - 0.06, a.z + 0.05] : [s.x1 + 0.05, BELT.y, s.z + 0.12]), tilt = Math.sin(Math.PI * Math.min(1, slide)) * (f ? 0.32 : 0.42);
      g.position.set(...from).lerp(new THREE.Vector3(...to), slide).lerp(r.rest, drop * drop);
      g.rotation.set(f ? tilt * -1 : 0, r.turn * drop, f ? 0 : -tilt);
      if (r.landed) { g.position.copy(r.rest); g.rotation.set(0, r.turn, 0); }
    }
  }
}
