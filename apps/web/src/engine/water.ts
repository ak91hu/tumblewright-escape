import * as THREE from 'three/webgpu';
import { abs, attribute, cameraPosition, dot, exp, float, floor, Fn, fract, length, max, min, mix, normalize, positionGeometry, positionWorld, pow, reflector, sin, smoothstep, step, texture, time, transformNormalToView, uniform, varying, vec2, vec3, vec4, normalView } from 'three/tsl';
import { BURST, CARGO, DEBRIS, FIRE_DOOR, FLOATS, FLOOD, OFFICE, rng, toWorld, WATER_LEVEL, WATER_Z, WEIR, WELL, type Float, type V3 } from '@tumblewright/scene';
import { Flotsam } from './flotsam';
import { UNMIRRORED } from './models';
import { glossy, lit, near, noise, ripples, rooms, skies, type Room } from './materials';
import { PLACES } from './materials';

type N = any;

/** Directional sine waves as in flood.py, class Waves: [kx, ky, amplitude, phase, speed]. */
function waveSet(seed: number, amp: number, count = 7) {
  const r = rng(seed);
  return Array.from({ length: count }, () => {
    const a = r() * 6.28, l = 0.3 + 1.5 * r();
    return [Math.cos(a) * 6.28 / l, Math.sin(a) * 6.28 / l, amp * (0.002 + 0.006 * r()) * Math.sqrt(l / 0.6), r() * 6.28, Math.sqrt(9.81 * 6.28 / l) * 0.42] as const;
  });
}
const WAVES = waveSet(4, 1);

/** Body of silty water: dark olive below, a mirror on top, pale foam where it churns. */
function silt(m: N, foam: N, body: V3 = [0.03, 0.032, 0.02], white: V3 = [0.42, 0.42, 0.37], lace: N = noise(positionWorld.xz.mul(0.33)).g.mul(0.45).add(noise(positionWorld.xz.mul(1.35)).g.mul(0.55))) {
  const f: N = smoothstep(0.02, 0.4, foam.mul(1.35).sub(lace.mul(1.3))).mul(0.75).toVar();
  m.colorNode = mix(vec3(...body), vec3(...white), f);
  m.roughnessNode = mix(0.045, 0.55, f);
  m.metalness = 0;
  return f;
}

interface Floater { kind: Float; x: number; y: number; yaw: number; vx: number; vy: number; spin: number; phase: number; radius: number; home: [number, number, number]; gone: boolean }

const TURN = new THREE.Euler(0, 0, 0, 'YXZ'), SPIN = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
/** Matrix of a thing whose lowest point is at `at` (Blender axes), turned by `yaw` and tilted. */
const lay = (at: V3, yaw: number, nod: number, roll: number) => new THREE.Matrix4().compose(new THREE.Vector3(...toWorld(at)), SPIN.setFromEuler(TURN.set(nod, yaw, roll, 'YXZ')), ONE);

const EDGE = WELL.y1 - 1.8, STEP = 0.55;
/** Height of the floor and of the steps under a place in the stairwell. */
const ground = (x: number, y: number) => (y > EDGE ? 0 : (x > FIRE_DOOR.x ? 1 : -1) * Math.min(1, (EDGE - y) / 2.6) * 1.65);
/** Where the water falls down the shaft: left end and width of the edge it runs over, and the height of that edge. */
const FALLS = [{ x: FIRE_DOOR.x + 0.16, w: 0.42, z: WELL.storey }, { x: FIRE_DOOR.x - 0.56, w: 0.2, z: 2 * WELL.storey }] as const;

/** Water that runs over the edge of a landing: a sheet that is torn into strands and drops on its way down. */
class Falls {
  group = new THREE.Group();
  /** Height of the water below, and how much comes down. */
  level = uniform(WATER_Z);
  flow = uniform(1);
  constructor() {
    const t: N = time;
    for (const [n, { x, w, z }] of FALLS.entries()) for (const layer of [0, 1, 2]) {
      const mist = layer === 2, g = new THREE.PlaneGeometry(1, 1, 14, 48), m: N = new THREE.MeshStandardNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, roughness: 0.12 });
      const u: N = positionGeometry.x.add(0.5), k: N = positionGeometry.y.oneMinus().sub(0.5), end: N = max(0.01, float(z).sub(this.level)).mul(2 / 9.81).sqrt(), fall: N = k.mul(end).toVar();
      const sway: N = noise(vec2(u.mul(0.21).add(n * 0.3 + layer * 0.17), t.mul(0.35).sub(fall.mul(0.5)))).rg.sub(0.5).mul(fall).mul(0.34);
      m.positionNode = vec3(u.sub(0.5).mul(fall.mul(-0.35).add(1)).mul(mist ? w * 1.7 : w).add(x + w / 2).add(sway.x), float(z - 0.004).sub(fall.mul(fall).mul(4.905)), float(-EDGE + 0.03 + layer * 0.025).add(fall.mul(STEP)).add(sway.y));
      const across: N = varying(u), time0: N = varying(fall), share: N = varying(k), rush: N = t.mul(1.9).add(layer * 0.4 + n * 0.7);
      // The pattern is carried along by the fall, so the strands stretch the faster they get.
      const down: N = time0.sub(rush).toVar(), at = (wide: number, long: number): N => vec2(across.mul(w * wide).add(layer * 0.31), down.mul(long));
      // A glassy sheet at the sill, streaks a finger wide below it, and threads as fine as rain where it has fallen for a storey.
      const strand: N = noise(at(mist ? 1.6 : 7, 0.3)).g.mul(0.44).add(noise(at(19, 0.55)).g.mul(0.32)).add(noise(at(46, 1.1)).b.mul(0.24)).toVar();
      const edge: N = smoothstep(0, mist ? 0.45 : 0.14, across).mul(smoothstep(1, mist ? 0.55 : 0.86, across)), torn: N = share.sqrt().mul(0.24).add(0.28).add(this.flow.oneMinus().mul(0.22));
      m.colorNode = mix(vec3(0.17, 0.19, 0.175), vec3(0.95, 1, 0.97), smoothstep(0.42, 0.68, strand).mul(share.mul(0.6).add(0.4)));
      m.opacityNode = (mist ? smoothstep(0.3, 0.75, strand).mul(share).mul(0.2) : smoothstep(torn, torn.add(0.27), strand).mul(share.mul(-0.2).add(1))).mul(edge).mul(smoothstep(0, 0.02, this.flow));
      m.normalNode = transformNormalToView(normalize(vec3(strand.sub(0.5).mul(1.5), 0.2, 1)));
      const mesh = new THREE.Mesh(g, lit(m, rooms.stairs, undefined, 0.8));
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      this.group.add(mesh);
    }
    // Drops jump where it lands.
    const count = 260, drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 5, 4), undefined, count), r = rng(77), from = new Float32Array(count * 4), speed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const { x, w, z } = FALLS[i % 4 ? 0 : 1], a = r() * 6.28, out = 0.3 + 0.9 * r() ** 2;
      drops.setMatrixAt(i, new THREE.Matrix4());
      from.set([x + w * r(), 0, -(EDGE - 0.03 - STEP * Math.sqrt((2 * (z - WATER_Z)) / 9.81)) + (r() - 0.5) * 0.08, 0.0016 + 0.005 * r() ** 3], i * 4);
      speed.set([Math.cos(a) * out, 0.8 + 1.7 * r(), Math.sin(a) * out, r()], i * 4);
    }
    drops.geometry.setAttribute('origin', new THREE.InstancedBufferAttribute(from, 4));
    drops.geometry.setAttribute('speed', new THREE.InstancedBufferAttribute(speed, 4));
    const m: N = new THREE.MeshStandardNodeMaterial({ roughness: 0.05, color: 0xb4b9b2 }), a: N = attribute('origin', 'vec4'), v: N = attribute('speed', 'vec4'), life: N = fract(t.mul(1.7).add(v.w)).mul(0.6);
    const height: N = v.y.mul(life).sub(life.mul(life).mul(4.905));
    m.positionNode = positionGeometry.mul(vec3(1, 2.2, 1)).mul(a.w).mul(step(0, height)).mul(smoothstep(0, 0.3, this.flow)).add(vec3(a.x.add(v.x.mul(life)), this.level.add(height), a.z.add(v.z.mul(life))));
    drops.material = lit(m, rooms.stairs);
    drops.frustumCulled = false;
    this.group.add(drops);
  }
}

/** The flooded stairwell: one grid, waves in the vertex shader, rings around the swimmer. */
export class StairWater {
  group = new THREE.Group();
  level = WATER_Z;
  #level = uniform(WATER_Z);
  /** Height of the water in the open door: some of it is lost on the way, as over any weir. */
  get edge() { return this.level - Math.max(0, this.level) * WEIR * this.#pull.value; }
  #swimmer = uniform(new THREE.Vector3(0, 0, 0));
  #effort = uniform(0);
  #pull = uniform(0);
  #calm = uniform(1);
  #mirror?: N;
  #debris: Floater[] = [];
  #things = new Flotsam(DEBRIS.map(([kind]) => kind), PLACES.stairs);
  #falls = new Falls();
  /** The level at which everything has come to rest. */
  #rested?: number;
  #below: THREE.Mesh;
  #then = 0;
  /** Something bumps against the wall or the swimmer, with the strength of the blow. */
  onKnock?: (at: V3, strength: number) => void;
  mesh: THREE.Mesh;

  constructor(reflections: boolean) {
    const w = WELL.x1 - WELL.x0 + 0.04, d = WELL.y1 - WELL.y0 + 0.04, cx = (WELL.x0 + WELL.x1) / 2, cy = (WELL.y0 + WELL.y1) / 2;
    const geometry = new THREE.PlaneGeometry(w, d, 110, 150).rotateX(-Math.PI / 2).translate(cx, 0, -cy), m: N = new THREE.MeshStandardNodeMaterial();
    const p: N = vec2(positionGeometry.x, positionGeometry.z.negate());
    // Height and its gradient, so that the normal is exact in every pixel.
    const surface = Fn(([q]: N[]) => {
      const h: N = float(0).toVar(), g: N = vec2(0).toVar();
      for (const [kx, ky, a, ph, sp] of WAVES) {
        const t: N = q.x.mul(kx).add(q.y.mul(ky)).add(ph).add(time.mul(sp)).toVar();
        h.addAssign(sin(t).mul(a));
        g.addAssign(vec2(kx, ky).mul(sin(t.add(1.5708)).mul(a)));
      }
      const to: N = q.sub(this.#swimmer.xy).toVar(), r: N = length(to).add(0.02).toVar(), wave: N = r.mul(21).sub(time.mul(7)).toVar(), fall: N = exp(r.mul(-1.9)).mul(this.#effort).mul(0.011).toVar();
      h.addAssign(sin(wave).mul(fall));
      g.addAssign(to.div(r).mul(sin(wave.add(1.5708)).mul(fall).mul(21)));
      // Rings run out from under the falling water.
      for (const { x, w, z } of FALLS) {
        const off: N = q.sub(vec2(x + w / 2, EDGE - 0.03 - STEP * Math.sqrt((2 * (z - WATER_Z)) / 9.81))).toVar(), far: N = length(off).add(0.05).toVar(), beat: N = far.mul(26).sub(time.mul(13)).add(sin(time.mul(5.3)).mul(0.8)).toVar(), size: N = exp(far.mul(-1.5)).mul(this.#falls.flow).mul(0.0065 * Math.sqrt(w * 2.4)).toVar();
        h.addAssign(sin(beat).mul(size));
        g.addAssign(off.div(far).mul(sin(beat.add(1.5708)).mul(size).mul(26)));
      }
      // Draw-down towards the open door.
      const dx: N = q.x.sub(FIRE_DOOR.x).div(1.6), dy: N = max(0, float(WELL.y1).sub(q.y)), pull: N = exp(dx.mul(dx).negate()).mul(exp(dy.div(-0.9))).mul(this.#pull).toVar();
      h.mulAssign(this.#calm);
      g.mulAssign(this.#calm);
      const drop: N = pull.mul(max(0, this.#level)).mul(WEIR).toVar();
      h.subAssign(drop);
      g.addAssign(vec2(dx.mul(drop).mul(1.25), drop.mul(-1.11)));
      return vec3(h, g);
    });
    const s: N = surface(p);
    m.positionNode = vec3(positionGeometry.x, this.#level.add(s.x), positionGeometry.z);
    const at: N = varying(p), f: N = surface(at).toVar(), small: N = noise(at.mul(0.9).add(time.mul(0.02))).rg.sub(0.5).add(noise(at.mul(1.7).sub(time.mul(0.03))).gr.sub(0.5)).mul(0.1)
      // Fine ripples break the mirror up close.
      .add(noise(at.mul(4.6).add(time.mul(0.07))).rg.sub(0.5).add(noise(at.mul(7.9).sub(time.mul(0.09))).gr.sub(0.5)).mul(0.035)).mul(this.#calm);
    const normal: N = normalize(vec3(f.y.negate().sub(small.x), 1, f.z.add(small.y))).toVar();
    m.normalNode = transformNormalToView(normal);
    const close: N = length(at.sub(this.#swimmer.xy)), streak: N = pow(max(0, sin(at.x.sub(FIRE_DOOR.x).mul(17).add(at.y.mul(6)).add(time.mul(9)))), 3);
    const door: N = exp(length(at.sub(vec2(FIRE_DOOR.x, WELL.y1))).mul(-1.6)).mul(this.#pull);
    const landing: N = FALLS.reduce((sum: N, { x, w, z }) => sum.add(exp(length(at.sub(vec2(x + w / 2, EDGE - 0.03 - STEP * Math.sqrt((2 * (z - WATER_Z)) / 9.81))).mul(vec2(0.42 / (w + 0.12), 1))).mul(-4.6)).mul(0.85)), float(0)).mul(this.#falls.flow);
    silt(m, landing.add(smoothstep(0.5, 0.05, close).mul(this.#effort).mul(0.42)).add(door.mul(streak.mul(0.35).add(0.12))));
    // Silt drifts through the water in clouds.
    m.colorNode = (m.colorNode as N).mul(noise(at.mul(0.16).add(time.mul(0.006))).g.mul(0.6).add(noise(at.mul(0.47).sub(time.mul(0.011))).g.mul(0.4)).mul(0.6).add(0.62));
    if (reflections) {
      // A real mirror image: the railings, the door and the lamps stand on the water.
      const mirror: N = (this.#mirror = reflector({ resolutionScale: 0.5, bounces: false } as N));
      mirror.uvNode = mirror.uvNode.add(normal.xz.mul(vec2(0.09, 0.16)));
      mirror.target.rotateX(-Math.PI / 2);
      this.group.add(mirror.target);
      const view: N = normalize(cameraPosition.sub(positionWorld)), fresnel: N = pow(dot(view, normal).clamp(0, 1).oneMinus(), 5).mul(0.96).add(0.04);
      m.emissiveNode = mirror.rgb.mul(fresnel).mul(0.95);
    }
    this.mesh = new THREE.Mesh(geometry, lit(m, rooms.stairs, undefined, reflections ? 0.12 : 1));
    // The shader moves the surface up and down, so its bounds follow the level. Out of sight it costs no mirror image.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, this.level, -cy), Math.hypot(w, d) / 2 + 0.5);
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
    for (const [i, [kind, x, y, yaw]] of DEBRIS.entries()) this.#debris.push({ kind, x, y, yaw, vx: 0, vy: 0, spin: 0, phase: i * 1.7, radius: FLOATS[kind].radius * 0.85, home: [x, y, yaw], gone: false });
    this.group.add(this.#things.group, this.#falls.group);
    // From below the surface is a bright, trembling disc above the eye and a dark mirror around it.
    const under: N = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide }), up: N = normalize(positionWorld.sub(cameraPosition)).y, tilt: N = surface(varying(p)).toVar();
    under.positionNode = m.positionNode;
    const window: N = smoothstep(0.5, 0.82, up.add(tilt.y.add(tilt.z).mul(0.9)).add(noise(positionWorld.xz.mul(0.9).add(time.mul(0.05))).g.sub(0.5).mul(0.5)));
    under.colorNode = mix(vec3(0.012, 0.017, 0.01), vec3(0.2, 0.22, 0.15), window);
    this.#below = new THREE.Mesh(geometry, under);
    this.group.add(this.#below);
  }

  /** Leaves the small things of the office out of the mirror image. */
  simplifyMirror(camera: THREE.Camera) { (this.#mirror as N)?.reflector.getVirtualCamera(camera).layers.set(0); }

  /** Same waves as the shader, for the camera and the things that float. Blender axes. */
  height(x: number, y: number, t: number) {
    let h = 0;
    for (const [kx, ky, a, ph, sp] of WAVES) h += a * Math.sin(kx * x + ky * y + ph + sp * t);
    return this.level + h * this.#calm.value;
  }
  /** `pull` is the draw-down at the open door, `effort` the splashing of the swimmer. */
  update(t: number, swimmer: THREE.Vector3, effort: number, pull: number) {
    this.#level.value = this.level;
    this.mesh.geometry.boundingSphere!.center.y = this.level;
    this.#swimmer.value.set(swimmer.x, -swimmer.z, 0);
    this.#effort.value = effort;
    this.#pull.value = pull;
    this.#calm.value = this.level < -5 ? 0.12 : 1;
    if (this.#mirror) this.#mirror.target.position.y = this.level;
    const dt = THREE.MathUtils.clamp(t - this.#then, 0, 0.05), sx = swimmer.x, sy = -swimmer.z;
    this.#then = t;
    this.#falls.level.value = Math.max(this.level, this.level > 0 ? 0.3 : 0.1);
    this.#falls.flow.value = THREE.MathUtils.smoothstep(this.level, WATER_LEVEL.low - 0.1, 0.4) * 0.8 + (this.level < WATER_LEVEL.low - 0.05 ? 0 : 0.2);
    this.#falls.group.visible = this.#falls.flow.value > 0;
    // Once the water has left the landing, nothing moves any more.
    if (this.level === this.#rested) return;
    this.#rested = this.level === WATER_LEVEL.low || this.level === WATER_LEVEL.drained ? this.level : undefined;
    for (const [i, d] of this.#debris.entries()) {
      const { draft, rock } = FLOATS[d.kind], floor = ground(d.x, d.y), h = this.height(d.x, d.y, t) - draft, up = h - floor;
      if (d.gone || this.level < -5 && floor < 0) { this.#things.place(i); continue; }
      if (up <= 0) {
        // It has come to rest, on the floor or across the steps.
        const lean = floor && d.y > EDGE - 2.6 ? (d.x > FIRE_DOOR.x ? 1 : -1) * 0.565 : 0, c = Math.cos(d.yaw), n = Math.sin(d.yaw);
        this.#things.place(i, lay([d.x, d.y, floor + (lean ? 0.05 : 0)], d.yaw, -lean * c, -lean * n));
        continue;
      }
      if (dt) this.#float(d, t, dt, sx, sy, effort, pull);
      if (d.gone) { this.#things.place(i); continue; }
      // The slope of the water under both ends tilts the thing that floats on it; the floor takes the last of it.
      const { x, y } = d, e = Math.max(0.06, d.radius), c = Math.cos(d.yaw), n = Math.sin(d.yaw), free = Math.min(1, up / 0.08);
      const roll = (this.height(x + c * e, y + n * e, t) - this.height(x - c * e, y - n * e, t)) / (2 * e), nod = (this.height(x - n * e, y + c * e, t) - this.height(x + n * e, y - c * e, t)) / (2 * e);
      this.#things.place(i, lay([x, y, h], d.yaw, (-nod * 1.4 + Math.sin(t * 1.3 + d.phase) * rock) * free, (roll * 1.4 + Math.cos(t * 1.1 + d.phase) * rock) * free));
    }
  }

  /** Puts everything back for a new game. */
  reset() { this.#rested = undefined; for (const d of this.#debris) { [d.x, d.y, d.yaw] = d.home; d.vx = d.vy = d.spin = 0; d.gone = false; } }

  /** A slow eddy carries the things around, the swimmer pushes them aside, and the open door swallows them. */
  #float(d: Floater, t: number, dt: number, sx: number, sy: number, effort: number, pull: number) {
    const cx = (WELL.x0 + WELL.x1) / 2, dx = FIRE_DOOR.x - d.x, dy = WELL.y1 + 0.3 - d.y, far = Math.hypot(dx, dy) + 0.1, rush = pull * Math.min(3, 2.2 / far);
    const ax = Math.sin(t * 0.21 + d.phase) * 0.03 - (d.y - WELL.y1 + 2) * 0.008 + (dx / far) * rush, ay = Math.cos(t * 0.17 + d.phase * 1.3) * 0.03 + (d.x - cx) * 0.008 + (dy / far) * rush;
    d.vx += (ax - d.vx) * Math.min(1, dt * (0.6 + pull * 4));
    d.vy += (ay - d.vy) * Math.min(1, dt * (0.6 + pull * 4));
    const knock = (speed: number) => { if (speed > 0.22 && d.radius > 0.09) this.onKnock?.([d.x, d.y, this.level], Math.min(1, speed)); };
    const wx = d.x - sx, wy = d.y - sy, gap = Math.hypot(wx, wy) || 1, near = d.radius + 0.34;
    if (pull < 0.1 && gap < near + 0.5) {
      // The strokes drive a wave before them; at arm's length things are pushed away.
      const push = gap < near ? 2.4 : 0.35 * effort * (1 - (gap - near) / 0.5);
      d.vx += (wx / gap) * push * dt;
      d.vy += (wy / gap) * push * dt;
      d.spin += (Math.sin(d.phase) * push - d.spin) * dt * 2;
      if (gap < near - 0.06) { d.x = sx + (wx / gap) * (near - 0.06); d.y = sy + (wy / gap) * (near - 0.06); }
    }
    for (const o of this.#debris) {
      if (o === d || o.gone) continue;
      const ox = d.x - o.x, oy = d.y - o.y, l = Math.hypot(ox, oy) || 1, m = (d.radius + o.radius) * 0.82;
      if (l < m) { d.vx += (ox / l) * (m - l) * 3 * dt; d.vy += (oy / l) * (m - l) * 3 * dt; }
    }
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.spin *= 1 - dt * 0.5;
    d.yaw += (d.spin + Math.sin(t * 0.1 + d.phase) * 0.03 + rush * Math.sin(d.phase) * 1.5) * dt;
    if (pull > 0.1 && d.y > WELL.y1 - 0.1 && Math.abs(d.x - FIRE_DOOR.x) < 0.6) { d.gone = true; return; }
    const r = d.radius * 0.8, x0 = WELL.x0 + r, x1 = WELL.x1 - r, y0 = WELL.y0 + r, y1 = WELL.y1 - r;
    if (d.x < x0 || d.x > x1) { knock(Math.abs(d.vx)); d.x = THREE.MathUtils.clamp(d.x, x0, x1); d.vx *= -0.4; }
    if (d.y < y0 || (d.y > y1 && (pull < 0.1 || Math.abs(d.x - FIRE_DOOR.x) > 0.45))) { knock(Math.abs(d.vy)); d.y = THREE.MathUtils.clamp(d.y, y0, y1); d.vy *= -0.4; }
    // The steps that rise out of the water on the right.
    if (d.x > FIRE_DOOR.x && d.y < WELL.y1 - 2.6 - r && d.home[1] > WELL.y1 - 2.6) { d.y = WELL.y1 - 2.6 - r; d.vy = Math.abs(d.vy) * 0.3; }
  }
}

/** Place, depth of the water and direction of one thing per frame; null before it comes through the door. */
export type Track = ([number, number, number, number] | null)[];
/**
 * The surge over the office floor. Depth, slope and foam of the water come from a simulation that was baked into a
 * vertex animation texture (tools/assets/burst.mjs); the shader adds ripples that are too small for its grid.
 */
export class Surge {
  mesh: THREE.Mesh;
  spray: THREE.InstancedMesh;
  mist: THREE.InstancedMesh;
  /** What the flood carries into the office and leaves on its floor. */
  #things = new Flotsam(CARGO, PLACES.office);
  cargo = this.#things.group;
  /** How far each thing has been kicked aside since. */
  #moved = CARGO.map((): V3 => [0, 0, 0]);
  #lying = false;
  #tracks: Track[];
  #t = uniform(0);
  #sink = uniform(0);
  #edge = uniform(0);
  constructor(animation: THREE.Texture, tracks: Track[]) {
    this.#tracks = tracks;
    this.cargo.traverse((o) => o.layers.set(UNMIRRORED));
    const { columns, rows, points: [w, h], x: x0, size, seconds, ease, height, slope } = BURST, last = columns * rows - 1, hinge = FIRE_DOOR.x, y0 = FIRE_DOOR.y - 0.2;
    const geometry = new THREE.PlaneGeometry(size[0], size[1], near ? 200 : 120, near ? 260 : 156).rotateX(-Math.PI / 2).translate(x0, 0, -(y0 + size[1] / 2));
    const m: N = new THREE.MeshStandardNodeMaterial({ transparent: true }), p: N = vec2(positionGeometry.x.sub(x0), positionGeometry.z.negate().sub(y0));
    /** Depth, both slopes and foam, blended between two frames. */
    const body = (q: N): N => {
      const half: N = vec2(0.5 / w, 0.5 / h), at: N = vec2(q.x.div(size[0]).add(0.5), q.y.div(size[1])).clamp(half, half.oneMinus()).toVar(), frame: N = pow(this.#t.div(seconds).clamp(0, 1), 1 / ease).mul(last).toVar(), k: N = floor(frame).toVar();
      const look = (n: N): N => (texture(animation, vec2(n.mod(columns), floor(n.div(columns))).add(at).div(vec2(columns, rows))) as N).level(0);
      const v: N = mix(look(k), look(min(k.add(1), float(last))), fract(frame));
      return vec4(v.x.mul(height[1] - height[0]).add(height[0]), v.yz.sub(0.5).mul(2 * slope), v.w);
    };
    const dry = this.#sink.oneMinus();
    // In the door the flood continues the water of the stairwell, a finger lower, so that no gap opens between the two.
    const depth = (q: N, d: N): N => mix(max(0, this.#edge.sub(0.015)), d.mul(dry), smoothstep(0, 0.35, q.y).max(step(FIRE_DOOR.w, abs(q.x.add(x0 - hinge)))));
    // Deep and fast water heaves: lumps as large as a head run with it.
    const heave = (q: N, d: N): N => {
      const w: N = noise(q.mul(0.045)).r.mul(11), run: N = this.#t, wave = (x: number, y: number, speed: number, bend: number): N => sin(q.x.mul(x).add(q.y.mul(y)).sub(run.mul(speed)).add(w.mul(bend)));
      return wave(1.2, 3.6, 6.4, 1).mul(0.4).add(wave(-3.3, 5.1, 8.6, 1.4).mul(0.33)).add(wave(5.6, 6.4, 10.5, -1).mul(0.27)).mul(smoothstep(0.03, 0.4, d)).mul(0.085).mul(smoothstep(0.05, 0.6, q.y)).mul(dry);
    };
    const tall: N = depth(p, body(p).x).toVar();
    m.positionNode = vec3(positionGeometry.x, tall.add(heave(p, tall)).sub(0.006), positionGeometry.z);
    const at: N = varying(p), c: N = body(at).toVar(), deep: N = depth(at, c.x).toVar(), along: N = normalize(at.add(vec2(x0 - hinge, 1.1)));
    const eddy: N = vec2(noise(at.mul(0.11)).r, noise(at.mul(0.11).add(0.37)).r).sub(0.5).mul(0.5).toVar();
    // Ripples run with the water, straight through the door and then apart. Two layers take turns, so that they never stretch.
    const layer = (phase: number): N => { const k: N = fract(this.#t.mul(0.9).add(phase)); const q: N = at.add(eddy).sub(along.mul(k.mul(2.2))).toVar(), streak: N = noise(q.mul(1.9).add(phase)).g.mul(0.5).add(noise(q.mul(4.3).add(phase)).g.mul(0.5)); return vec4(noise(q.mul(0.55).add(phase)).rg.sub(0.5), streak, abs(k.sub(0.5)).mul(2).oneMinus()); };
    const one: N = layer(0).toVar(), two: N = layer(0.5).toVar(), chop: N = one.xy.mul(one.w).add(two.xy.mul(two.w)).mul(smoothstep(0, 0.12, c.x).mul(smoothstep(12, 2, length(cameraPosition.sub(positionWorld))).mul(0.3).add(0.1))).toVar();
    const bump: N = heave(at, deep).toVar(), lean: N = c.yz.mul(smoothstep(0, 0.35, at.y)).add(vec2(heave(at.add(vec2(0.06, 0)), deep), heave(at.add(vec2(0, 0.06)), deep)).sub(bump).div(0.06)).toVar();
    m.normalNode = transformNormalToView(normalize(vec3(lean.x.add(chop.x).negate(), 1, lean.y.add(chop.y))));
    // Behind the door it is still the dark water of the stairwell; it turns white where it has fallen onto the carpet.
    const fallen: N = smoothstep(0.2, 2.6, at.y).toVar();
    const froth: N = silt(m, c.w.mul(0.62).add(bump.max(0).mul(4.5)).add(smoothstep(0.3, 0.75, length(c.yz)).mul(0.17)).add(smoothstep(0.035, 0.012, c.x).mul(0.2)).mul(fallen.mul(0.7).add(0.3)).mul(dry.mul(0.6).add(0.4)), [0.055, 0.046, 0.027], [0.36, 0.345, 0.3], one.z.mul(one.w).add(two.z.mul(two.w)));
    m.colorNode = (m.colorNode as N).mul(mix(vec3(0.5, 0.62, 0.68), vec3(1), fallen));
    // Churned water breaks the sun into a broad shine, not into single sparks.
    m.roughnessNode = max(m.roughnessNode, 0.2);
    // Silty water hides the floor from a hand's breadth on; the last film disappears into the carpet. The wall beside the door stays dry.
    const beside: N = abs(at.x.add(x0 - hinge)), opening: N = max(step(0.2, at.y), step(beside, FIRE_DOOR.w / 2)).mul(max(smoothstep(0.2, 0.9, at.y), step(beside, 2.3)));
    m.opacityNode = smoothstep(0.003, 0.014, deep).mul(max(exp(deep.mul(-38)).oneMinus(), froth)).mul(opening);
    this.mesh = new THREE.Mesh(geometry, lit(m, rooms.office));
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;

    // Drops thrown off the door and the front: ballistic paths, evaluated in the vertex shader and stretched along them.
    const n = near ? 2600 : 900, drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 5, 4), undefined, n), r = rng(31), from = new Float32Array(n * 4), speed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      drops.setMatrixAt(i, new THREE.Matrix4());
      const jet = r() < 0.55, side = (r() - 0.5) * 0.95, angle = (r() - 0.5) * 2.2, reach = jet ? 0 : 0.6 + r() * 5.5;
      from.set([hinge + side + Math.sin(angle) * reach, jet ? 0.15 + r() * 0.65 : 0.1, -(FIRE_DOOR.y + Math.cos(angle) * reach), 0.0018 + 0.0085 * r() ** 4], i * 4);
      speed.set([side * 1.6 + Math.sin(angle) * (jet ? 0.6 : 1.4), 0.5 + 2.6 * r(), -(jet ? 1.6 + 3.6 * r() : 1 + 1.4 * r()), jet ? r() * 0.6 : reach * 0.4 + r() * 0.5], i * 4);
    }
    drops.geometry.setAttribute('origin', new THREE.InstancedBufferAttribute(from, 4));
    drops.geometry.setAttribute('speed', new THREE.InstancedBufferAttribute(speed, 4));
    const dm: N = new THREE.MeshStandardNodeMaterial({ roughness: 0.04, color: 0xa9aca2 }), a: N = attribute('origin', 'vec4'), v: N = attribute('speed', 'vec4');
    const since: N = this.#t.sub(v.w), life: N = since.mul(1.15).add(a.w.mul(91)).fract().mul(0.85), alive: N = smoothstep(0, 0.05, since).mul(smoothstep(8.2, 3.4, this.#t.add(a.w.mul(400).fract().mul(2))));
    const fly: N = v.xyz.sub(vec3(0, life.mul(9.8), 0)), dir: N = normalize(fly);
    dm.positionNode = positionGeometry.add(dir.mul(dot(positionGeometry, dir)).mul(length(fly).mul(0.75))).mul(a.w).mul(alive).add(a.xyz).add(v.xyz.mul(life)).sub(vec3(0, life.mul(life).mul(4.9), 0)).max(vec3(-99, 0.002, -99));
    this.spray = drops;
    drops.material = lit(dm, rooms.office);
    drops.frustumCulled = false;

    // Fine spray hangs over the door and the front.
    const puffs = 54, mist = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), undefined, puffs), born = new Float32Array(puffs * 4);
    for (let i = 0; i < puffs; i++) { mist.setMatrixAt(i, new THREE.Matrix4()); born.set([(r() - 0.5) * 1.3, 0.15 + r() * 0.6, r() ** 1.3 * 6.2, r()], i * 4); }
    mist.geometry.setAttribute('born', new THREE.InstancedBufferAttribute(born, 4));
    const mm: N = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }), g: N = attribute('born', 'vec4'), age: N = this.#t.sub(g.z).div(1.5).clamp(0, 1), grow: N = age.mul(1.5).add(0.35);
    const middle: N = vec3(g.x.mul(age.mul(2).add(0.5)).add(hinge), g.y.add(age.mul(0.35)), float(-(FIRE_DOOR.y + 0.1)).sub(age.mul(g.w.mul(2.6).add(1.2))));
    const facing: N = normalize(cameraPosition.sub(middle)), side: N = normalize(vec3(facing.z, 0, facing.x.negate())), over: N = vec3(0, 1, 0);
    mm.positionNode = middle.add(side.mul(positionGeometry.x.mul(grow))).add(over.mul(positionGeometry.y.mul(grow).mul(0.8)));
    const disc: N = (varying(vec2(positionGeometry.x, positionGeometry.y)) as N).mul(2), cloud: N = noise(disc.mul(0.2).add(vec2(varying(g.w) as N, this.#t.mul(0.12)))).g;
    mm.colorNode = vec3(0.34, 0.34, 0.31);
    mm.opacityNode = smoothstep(1, 0.1, length(disc)).mul(smoothstep(0.25, 0.75, cloud)).mul(varying(sin(age.mul(3.1416)))).mul(0.3);
    mist.material = mm;
    mist.frustumCulled = false;
    mist.renderOrder = 2;
    this.mist = mist;

  }
  /** `t` seconds since the door burst, `edge` the height of the water in the door; the water sinks into the carpet between 9 and 17 s. */
  update(t: number, edge = 0) {
    this.#edge.value = edge;
    this.mesh.visible = t > 0 && t < 17;
    this.spray.visible = this.mist.visible = t > 0 && t < 8.4;
    this.#t.value = Math.min(t, BURST.seconds);
    this.#sink.value = THREE.MathUtils.smoothstep(t, 9, 17);
    if (t < 1) for (const m of this.#moved) m.fill(0);
    if (t > 17 && this.#lying) return;
    this.#lying = t > 17;
    // The tracks hold every second frame of the simulation.
    const frames = this.#tracks[0].length * 2, f = THREE.MathUtils.clamp((THREE.MathUtils.clamp(t / BURST.seconds, 0, 1) ** (1 / BURST.ease) * (frames - 1) - 1) / 2, 0, frames / 2 - 1), k = Math.min(frames / 2 - 2, Math.floor(f)), mix = f - k;
    for (const [i, kind] of CARGO.entries()) {
      const a = this.#tracks[i][k], b = this.#tracks[i][k + 1];
      if (!a || !b || t <= 0) { this.#things.place(i); continue; }
      const { draft, rock } = FLOATS[kind], part = (n: number) => THREE.MathUtils.lerp(a[n], b[n], mix), up = Math.max(0, part(2) * (1 - this.#sink.value) - draft), sway = Math.min(1, up / 0.06) * (rock + 0.05) * 1.6;
      this.#rest(i, [part(0), part(1), up], part(3), Math.sin(t * 5.2 + i) * sway, Math.cos(t * 4.4 + i * 2) * sway);
    }
  }
  #rest(i: number, [x, y, z]: V3, yaw: number, nod = 0, roll = 0) {
    const [dx, dy, turn] = this.#moved[i];
    this.#things.place(i, lay([x + dx, y + dy, z + 0.001], yaw + turn, nod, roll));
  }
  /** Whoever walks through the things on the floor pushes them aside. Blender axes; returns the kind of what was hit. */
  nudge(x: number, y: number): Float | undefined {
    if (!this.#lying) return undefined;
    let hit: Float | undefined;
    for (const [i, kind] of CARGO.entries()) {
      const end = this.#tracks[i].at(-1), m = this.#moved[i];
      if (!end) continue;
      const dx = end[0] + m[0] - x, dy = end[1] + m[1] - y, l = Math.hypot(dx, dy) || 1, gap = FLOATS[kind].radius * 0.75 + 0.2 - l;
      if (gap <= 0) continue;
      m[0] = THREE.MathUtils.clamp(m[0] + (dx / l) * gap, OFFICE.x0 + 0.3 - end[0], OFFICE.x1 - 0.3 - end[0]);
      m[1] = THREE.MathUtils.clamp(m[1] + (dy / l) * gap, FIRE_DOOR.y + 0.3 - end[1], OFFICE.y1 - 0.3 - end[1]);
      m[2] += Math.sin(i * 2.4) * gap * 3;
      this.#rest(i, [end[0], end[1], 0], end[3]);
      hit = kind;
    }
    return hit;
  }
}

/** Flood water over the boulevard: sheets that follow a noise mask, with rings of rain. */
export function streetWater(): THREE.Mesh {
  const w = FLOOD.x[1] - FLOOD.x[0], d = FLOOD.y[1] - FLOOD.y[0], m: N = new THREE.MeshStandardNodeMaterial({ transparent: true });
  const geometry = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate((FLOOD.x[0] + FLOOD.x[1]) / 2, FLOOD.z, -(FLOOD.y[0] + FLOOD.y[1]) / 2);
  const p: N = vec2(positionWorld.x, positionWorld.z), away: N = smoothstep(9, 3, abs(p.x.sub(27))), reach: N = away.add(noise(p.mul(0.03)).r.sub(0.5).mul(1.5));
  const ring: N = ripples(p, 0.2), swell: N = noise(p.mul(0.12).add(time.mul(0.012))).rg.sub(0.5).mul(0.09);
  m.normalNode = transformNormalToView(normalize(vec3(ring.x.add(swell.x), 1, ring.y.add(swell.y))));
  const sheet: N = smoothstep(0.43, 0.5, reach).mul(0.96);
  m.colorNode = glossy(vec3(0.04, 0.045, 0.035), sheet, normalView);
  m.roughnessNode = float(0.03);
  m.opacityNode = sheet;
  m.depthWrite = false;
  const mesh = new THREE.Mesh(geometry, lit(m, skies.storm as Room));
  mesh.renderOrder = 1;
  return mesh;
}
