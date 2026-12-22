import * as THREE from 'three/webgpu';
import { attribute, texture, uv, vec2 } from 'three/tsl';
import { DIRECTOR, looseNotes, loosePapers, rng, SUITE, toWorld, type Loose, type Spot } from '@tumblewright/scene';
import { drawPapers } from './labels';
import { lit, near, rooms } from './materials';

type N = any;
interface Sheet {
  from: THREE.Vector3; fromTurn: THREE.Quaternion; to: THREE.Vector3; toTurn: THREE.Quaternion;
  /** Start and length of the flight, and the circle that the sheet draws in the air. */
  delay: number; seconds: number; angle: number; speed: number; radius: number; height: number; axis: THREE.Vector3; tumble: number;
  /** Lies on the floor and can be stirred up. */
  floor: boolean; /** How far it curls. */ curl: number; hop: number; drift: THREE.Vector3; turn: number;
}
/** Length of the flight of all papers in seconds. */
export const FLIGHT = 6.8;
const EYE = new THREE.Vector3(...toWorld([DIRECTOR.x, DIRECTOR.y - 0.2, 0])), UP = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
const NOTE_COLOURS = [[0.95, 0.82, 0.22], [0.98, 0.55, 0.62], [0.45, 0.8, 0.95], [0.6, 0.9, 0.45]] as const;

function place({ at, rot }: Spot): [THREE.Vector3, THREE.Quaternion] {
  const m = UP.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot, 'ZYX')).setPosition(...at)), p = new THREE.Vector3(), q = new THREE.Quaternion();
  m.decompose(p, q, new THREE.Vector3());
  return [p, q];
}
function flights(list: Loose[], seed: number): Sheet[] {
  const r = rng(seed), u = (a: number, b: number) => a + (b - a) * r(), lowest = Math.min(...list.map((l) => l.to.at[2])), highest = Math.max(...list.map((l) => l.to.at[2]));
  return list.map((l, i) => {
    const [from, fromTurn] = place(l.from), [to, toTurn] = place(l.to), level = (l.to.at[2] - lowest) / Math.max(0.001, highest - lowest);
    return {
      from, fromTurn, to, toTurn, delay: u(0, 1.1) + level * 1.1, seconds: u(3.4, 4.2), angle: Math.atan2(from.z - EYE.z, from.x - EYE.x), speed: u(3.4, 5), radius: u(0.7, 2.2), height: u(1.1, 2.5),
      axis: new THREE.Vector3(u(-1, 1), u(-1, 1), u(-1, 1)).normalize(), tumble: u(3, 8), floor: l.from.at[2] < 0.04, curl: 0.4 + u(0, 1) ** 2 * (l.from.at[2] < 0.04 ? i / 30 : 1.5), hop: 0, drift: new THREE.Vector3(), turn: 0,
    };
  });
}
const smooth = (a: number, b: number, t: number) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * x * (x * (x * 6 - 15) + 10); };

/** One kind of loose thing, drawn in one call. */
class Swarm {
  mesh: THREE.InstancedMesh;
  sheets: Sheet[];
  #matrix = new THREE.Matrix4();
  #at = new THREE.Vector3();
  #turn = new THREE.Quaternion();
  #spin = new THREE.Quaternion();
  #size = new THREE.Vector3(1, 1, 1);
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, list: Loose[], seed: number) {
    this.sheets = flights(list, seed);
    this.mesh = new THREE.InstancedMesh(geometry, material, list.length);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    this.pose(0);
  }
  /** Places everything at a moment of the flight, in seconds. */
  pose(t: number) { this.sheets.forEach((_, i) => this.#write(i, t)); this.mesh.instanceMatrix.needsUpdate = true; }
  #write(i: number, time: number) {
    const s = this.sheets[i], t = Math.min(1, Math.max(0, (time - s.delay) / s.seconds)), at = this.#at.copy(s.from), turn = this.#turn.copy(s.fromTurn);
    if (t > 0) {
      const a = s.angle + s.speed * t, k = s.radius * (1.15 - 0.45 * t), up = smooth(0, 0.4, t), down = smooth(0.52, 1, t);
      at.lerp(new THREE.Vector3(EYE.x + Math.cos(a) * k, s.height * (0.75 + 0.35 * t), EYE.z + Math.sin(a) * k * 0.85), up).lerp(s.to, down);
      // A sheet that glides down comes from above and leans into the curve.
      at.y += Math.sin(Math.PI * down) * 0.35;
      this.#spin.setFromAxisAngle(s.axis, s.tumble * t * (1 - down));
      turn.slerp(this.#spin.multiply(s.fromTurn), up).slerp(s.toTurn, down);
    } else if (s.hop > 0) { at.y += Math.sin(Math.PI * s.hop) * 0.1; this.#spin.setFromAxisAngle(s.axis, Math.sin(Math.PI * s.hop) * 0.5); turn.premultiply(this.#spin); }
    this.mesh.setMatrixAt(i, this.#matrix.compose(at, turn, this.#size.setZ(s.curl + (0.6 - s.curl) * smooth(0.52, 1, t))));
  }
  /** Somebody walks by: the papers next to the feet jump up and slide away. Returns whether anything moves. */
  stir(feet: THREE.Vector3, speed: number, dt: number): number {
    let moved = 0, started = 0;
    this.sheets.forEach((s, i) => {
      if (!s.floor) return;
      if (s.hop > 0) {
        s.hop = Math.max(0, s.hop - dt * 1.9);
        s.from.addScaledVector(s.drift, dt);
        s.from.x = Math.min(SUITE.x1 - 0.5, Math.max(SUITE.x0 + 0.2, s.from.x));
        s.from.z = Math.min(-SUITE.y0 - 0.25, Math.max(-SUITE.y1 + 0.2, s.from.z));
        s.fromTurn.premultiply(this.#spin.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.turn * dt));
        this.#write(i, 0);
        moved++;
      } else if (speed > 1.2) {
        const dx = s.from.x - feet.x, dz = s.from.z - feet.z, d = Math.hypot(dx, dz);
        if (d < 0.3) { s.hop = 1; s.drift.set(dx / (d + 0.01), 0, dz / (d + 0.01)).multiplyScalar(0.25 + speed * 0.09); s.turn = (Math.random() - 0.5) * 5; started++; }
      }
    });
    if (moved) this.mesh.instanceMatrix.needsUpdate = true;
    return started;
  }
}

/** The chaos of room 3: sheets of paper and sticky notes that rise and sort themselves when the report is filed. */
export class Papers {
  group = new THREE.Group();
  /** Seconds since they rose; negative while they lie about. */
  time = -1;
  #sheets: Swarm;
  #notes: Swarm;
  constructor() {
    const list = loosePapers(), page = new THREE.PlaneGeometry(0.21, 0.297, ...(near ? [5, 7] : [3, 5])), p = page.attributes.position;
    // Paper never lies quite flat.
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.0025 * Math.cos(p.getX(i) * 15) ** 2 + (p.getX(i) + p.getY(i) > 0 ? 0.5 : 0.11) * Math.max(0, Math.abs(p.getX(i) + p.getY(i)) - 0.14) ** 2 + 0.001);
    page.computeVertexNormals();
    const cells = new Float32Array(list.length * 2);
    list.forEach((l, i) => cells.set([(l.page % 4) / 4, Math.floor(l.page / 4) / 2], i * 2));
    page.setAttribute('cell', new THREE.InstancedBufferAttribute(cells, 2));
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 724;
    drawPapers(canvas.getContext('2d')!, canvas.width, canvas.height);
    const atlas = new THREE.CanvasTexture(canvas), paper: N = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, side: THREE.DoubleSide });
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.anisotropy = 4;
    paper.colorNode = texture(atlas, uv().mul(vec2(0.25, 0.5)).add(attribute('cell', 'vec2') as N)).rgb.mul(0.9);
    this.#sheets = new Swarm(page, lit(paper, rooms.suite), list, 5);
    const notes = looseNotes(), small = new THREE.PlaneGeometry(0.076, 0.076);
    this.#notes = new Swarm(small, lit(new THREE.MeshStandardNodeMaterial({ roughness: 0.8, side: THREE.DoubleSide }), rooms.suite), notes, 9);
    notes.forEach((n, i) => { const [r, g, b] = NOTE_COLOURS[n.page]; this.#notes.mesh.setColorAt(i, new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace)); });
    this.group.add(this.#sheets.mesh, this.#notes.mesh);
  }
  get flying() { return this.time >= 0 && this.time < FLIGHT; }
  get sorted() { return this.time >= FLIGHT; }
  /** Shows the room before or after, without the flight. */
  settle(sorted: boolean) { this.time = sorted ? FLIGHT : -1; this.#pose(); }
  rise() { this.time = 0; }
  #pose() { for (const s of [this.#sheets, this.#notes]) s.pose(Math.max(0, this.time)); }
  /** Moves what flies; returns whether the shadows have changed. */
  update(dt: number): boolean {
    if (!this.flying) return false;
    this.time = Math.min(FLIGHT, this.time + dt);
    this.#pose();
    return true;
  }
  stir(feet: THREE.Vector3, speed: number, dt: number) { return this.time < 0 ? this.#sheets.stir(feet, speed, dt) : 0; }
}
