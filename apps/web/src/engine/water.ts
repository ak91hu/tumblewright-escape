import * as THREE from 'three/webgpu';
import { abs, attribute, cameraPosition, dot, exp, float, floor, Fn, fract, length, max, min, mix, normalize, positionGeometry, positionWorld, pow, reflector, sin, smoothstep, texture, time, transformNormalToView, uniform, varying, vec2, vec3 } from 'three/tsl';
import { BURST, DEBRIS, FIRE_DOOR, FLOOD, buildDebris, rng, toWorld, WATER_Z, WELL, type V3 } from '@tumblewright/scene';
import { lit, noise, ripples, rooms, skies, type Room } from './materials';
import { PLACES } from './materials';
import { part } from './parts';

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
function silt(m: N, foam: N, body: V3 = [0.03, 0.032, 0.02]) {
  const lace: N = noise(positionWorld.xz.mul(0.33)).g.mul(0.45).add(noise(positionWorld.xz.mul(1.35)).g.mul(0.55)), f: N = smoothstep(0.02, 0.4, foam.mul(1.35).sub(lace.mul(1.3))).mul(0.75).toVar();
  m.colorNode = mix(vec3(...body), vec3(0.42, 0.42, 0.37), f);
  m.roughnessNode = mix(0.045, 0.55, f);
  m.metalness = 0;
  return f;
}

/** The flooded stairwell: one grid, waves in the vertex shader, rings around the swimmer. */
export class StairWater {
  group = new THREE.Group();
  level = WATER_Z;
  #level = uniform(WATER_Z);
  #swimmer = uniform(new THREE.Vector3(0, 0, 0));
  #effort = uniform(0);
  #pull = uniform(0);
  #calm = uniform(1);
  #mirror?: N;
  #debris: { object: THREE.Group; x: number; y: number; yaw: number; phase: number }[] = [];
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
      // Draw-down towards the open door.
      const dx: N = q.x.sub(FIRE_DOOR.x).div(1.6), dy: N = max(0, float(WELL.y1).sub(q.y)), pull: N = exp(dx.mul(dx).negate()).mul(exp(dy.div(-0.9))).mul(this.#pull).toVar();
      h.mulAssign(this.#calm);
      g.mulAssign(this.#calm);
      h.subAssign(pull.mul(0.4));
      g.addAssign(vec2(dx.mul(pull).mul(0.5), pull.mul(-0.44)));
      return vec3(h, g);
    });
    const s: N = surface(p);
    m.positionNode = vec3(positionGeometry.x, this.#level.add(s.x), positionGeometry.z);
    const at: N = varying(p), f: N = surface(at).toVar(), small: N = noise(at.mul(0.9).add(time.mul(0.02))).rg.sub(0.5).add(noise(at.mul(1.7).sub(time.mul(0.03))).gr.sub(0.5)).mul(0.1).mul(this.#calm);
    const normal: N = normalize(vec3(f.y.negate().sub(small.x), 1, f.z.add(small.y))).toVar();
    m.normalNode = transformNormalToView(normal);
    const near: N = length(at.sub(this.#swimmer.xy)), streak: N = pow(max(0, sin(at.x.sub(FIRE_DOOR.x).mul(17).add(at.y.mul(6)).add(time.mul(9)))), 3);
    const door: N = exp(length(at.sub(vec2(FIRE_DOOR.x, WELL.y1))).mul(-1.6)).mul(this.#pull);
    silt(m, smoothstep(0.5, 0.05, near).mul(this.#effort).mul(0.42).add(door.mul(streak.mul(0.35).add(0.12))));
    if (reflections) {
      // A real mirror image: the railings, the door and the lamps stand on the water.
      const mirror: N = (this.#mirror = reflector({ resolutionScale: 0.5, bounces: false } as N));
      mirror.uvNode = mirror.uvNode.add(normal.xz.mul(vec2(0.09, 0.16)));
      mirror.target.rotateX(-Math.PI / 2);
      this.group.add(mirror.target);
      const view: N = normalize(cameraPosition.sub(positionWorld)), fresnel: N = pow(dot(view, normal).clamp(0, 1).oneMinus(), 5).mul(0.98).add(0.02);
      m.emissiveNode = mirror.rgb.mul(fresnel).mul(0.95);
    }
    this.mesh = new THREE.Mesh(geometry, lit(m, rooms.stairs, undefined, reflections ? 0.12 : 1));
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
    for (const [i, [kind, x, y, yaw]] of DEBRIS.entries()) {
      const object = part((b) => buildDebris(b, kind), PLACES.stairs, i);
      this.group.add(object);
      this.#debris.push({ object, x, y, yaw, phase: i * 1.7 });
    }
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
    this.#swimmer.value.set(swimmer.x, -swimmer.z, 0);
    this.#effort.value = effort;
    this.#pull.value = pull;
    this.#calm.value = this.level < -5 ? 0.12 : 1;
    if (this.#mirror) this.#mirror.target.position.y = this.level;
    for (const d of this.#debris) {
      // The current carries the debris to the door; what sinks below the landing stays in the lower flights.
      const drift = pull * 0.5, x = d.x + (FIRE_DOOR.x - d.x) * drift * 0.6, y = d.y + (WELL.y1 - 0.7 - d.y) * drift, h = this.height(x, y, t);
      d.object.visible = this.level > 0.35;
      d.object.position.set(...toWorld([x + Math.sin(t * 0.11 + d.phase) * 0.08, y + Math.cos(t * 0.09 + d.phase) * 0.08, h]));
      d.object.rotation.set(Math.sin(t * 0.9 + d.phase) * 0.045, d.yaw + t * 0.01, Math.cos(t * 0.8 + d.phase) * 0.045);
    }
  }
}

/**
 * The surge over the office floor. The body of the water moves by a vertex animation texture (tools/assets/burst.mjs); its
 * rim and the foam at the front are functions of time.
 */
export class Surge {
  mesh: THREE.Mesh;
  spray: THREE.InstancedMesh;
  #t = uniform(0);
  #sink = uniform(0);
  constructor(animation: THREE.Texture) {
    const { columns, rows, points: [w, h], size, seconds, height, slope } = BURST, last = columns * rows - 1;
    const geometry = new THREE.PlaneGeometry(size[0], size[1], 190, 170).rotateX(-Math.PI / 2).translate(FIRE_DOOR.x, 0, -(FIRE_DOOR.y - 0.2 + size[1] / 2));
    const m: N = new THREE.MeshStandardNodeMaterial({ transparent: true }), p: N = vec2(positionGeometry.x.sub(FIRE_DOOR.x), positionGeometry.z.negate().sub(FIRE_DOOR.y - 0.2));
    /** Height and slopes of the body, blended between two frames. */
    const body = (q: N): N => {
      const half: N = vec2(0.5 / w, 0.5 / h), at: N = vec2(q.x.div(size[0]).add(0.5), q.y.div(size[1])).clamp(half, half.oneMinus()).toVar(), frame: N = this.#t.div(seconds).clamp(0, 1).mul(last).toVar(), k: N = floor(frame).toVar();
      const look = (n: N): N => (texture(animation, vec2(n.mod(columns), floor(n.div(columns))).add(at).div(vec2(columns, rows))) as N).level(0);
      const v: N = mix(look(k), look(min(k.add(1), float(last))), fract(frame));
      return vec3(v.x.mul(height[1] - height[0]).add(height[0]), v.yz.sub(0.5).mul(2 * slope));
    };
    /** Whether a point is under water, its distance to the front, and the rim there. */
    const shape = (q: N): N => {
      const t: N = this.#t, front: N = t.mul(3.4).sub(t.mul(t).mul(0.32)).add(sin(q.x.mul(2.3).add(1)).mul(0.3)).add(sin(q.x.mul(5.1).add(t.mul(2))).mul(0.15));
      const y: N = max(q.y, 0), wide: N = mix(0.495, y.mul(0.95).add(0.4), smoothstep(0.15, 0.3, y)), d: N = front.sub(q.y).toVar(), r: N = d.sub(0.12).div(0.1).toVar();
      return vec3(smoothstep(0, 0.12, d).mul(smoothstep(0, 0.1, abs(q.x).div(wide).oneMinus())), d, exp(r.mul(r).negate()).mul(0.045));
    };
    const s: N = shape(p).toVar();
    m.positionNode = vec3(positionGeometry.x, body(p).x.add(s.z).mul(s.x).mul(this.#sink.oneMinus()).max(0).add(0.004), positionGeometry.z);
    const at: N = varying(p), c: N = shape(at).toVar(), tilt: N = body(at).toVar();
    // The rim rises towards the front: its slope follows from its formula.
    const rise: N = tilt.z.add(c.z.mul(c.y.sub(0.12)).mul(200));
    m.normalNode = transformNormalToView(normalize(vec3(tilt.y.negate(), 1, rise)));
    const flow: N = noise(vec2(at.x.mul(0.8), at.y.mul(0.28).sub(this.#t.mul(0.7)))).toVar(), edge: N = exp(c.y.sub(0.1).div(0.22).mul(c.y.sub(0.1).div(0.22)).negate());
    silt(m, edge.mul(0.95).add(smoothstep(0.62, 0.9, flow.g).mul(0.5)).add(exp(at.y.sub(0.5).div(0.6).mul(at.y.sub(0.5).div(0.6)).negate()).mul(0.14)), [0.075, 0.064, 0.038]);
    m.opacityNode = c.x.mul(this.#sink.oneMinus());
    this.mesh = new THREE.Mesh(geometry, lit(m, rooms.office));
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;

    // Drops thrown off the door: ballistic paths, evaluated in the vertex shader.
    const n = 420, drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5), undefined, n), r = rng(31), from = new Float32Array(n * 4), speed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      drops.setMatrixAt(i, new THREE.Matrix4());
      from.set([FIRE_DOOR.x + (r() - 0.5) * 0.9, 0.1 + r() * 0.5, -(FIRE_DOOR.y - 0.1), 0.0016 + 0.0042 * r() ** 3], i * 4);
      speed.set([(r() - 0.5) * 2.6, 0.6 + 2.2 * r(), -(1.2 + 3 * r())], i * 3);
    }
    drops.geometry.setAttribute('origin', new THREE.InstancedBufferAttribute(from, 4));
    drops.geometry.setAttribute('speed', new THREE.InstancedBufferAttribute(speed, 3));
    const dm: N = new THREE.MeshStandardNodeMaterial({ roughness: 0.04, color: 0x34352c }), a: N = attribute('origin', 'vec4'), v: N = attribute('speed', 'vec3');
    const life: N = this.#t.mul(1.1).add(a.w.mul(91)).fract().mul(0.9), alive: N = smoothstep(4.5, 3, this.#t);
    dm.positionNode = positionGeometry.mul(a.w).mul(alive).mul(vec3(1, 1.6, 1)).add(a.xyz).add(v.mul(life)).sub(vec3(0, life.mul(life).mul(4.9), 0));
    this.spray = drops;
    drops.material = lit(dm, rooms.office);
    drops.frustumCulled = false;
  }
  /** `t` seconds since the door burst; the sheet sinks into the carpet between 5 and 9 s. */
  update(t: number) {
    this.mesh.visible = t > 0 && t < 9;
    this.spray.visible = t > 0 && t < 4.5;
    this.#t.value = Math.min(t, 5);
    this.#sink.value = THREE.MathUtils.smoothstep(t, 4.6, 9);
  }
}

/** Flood water over the boulevard: sheets that follow a noise mask, with rings of rain. */
export function streetWater(): THREE.Mesh {
  const w = FLOOD.x[1] - FLOOD.x[0], d = FLOOD.y[1] - FLOOD.y[0], m: N = new THREE.MeshStandardNodeMaterial({ transparent: true });
  const geometry = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate((FLOOD.x[0] + FLOOD.x[1]) / 2, FLOOD.z, -(FLOOD.y[0] + FLOOD.y[1]) / 2);
  const p: N = vec2(positionWorld.x, positionWorld.z), away: N = smoothstep(9, 3, abs(p.x.sub(27))), reach: N = away.add(noise(p.mul(0.03)).r.sub(0.5).mul(1.5));
  const ring: N = ripples(p, 0.2), swell: N = noise(p.mul(0.12).add(time.mul(0.012))).rg.sub(0.5).mul(0.09);
  m.normalNode = transformNormalToView(normalize(vec3(ring.x.add(swell.x), 1, ring.y.add(swell.y))));
  m.colorNode = vec3(0.04, 0.045, 0.035);
  m.roughnessNode = float(0.03);
  m.opacityNode = smoothstep(0.43, 0.5, reach).mul(0.96);
  m.depthWrite = false;
  const mesh = new THREE.Mesh(geometry, lit(m, skies.storm as Room));
  mesh.renderOrder = 1;
  return mesh;
}
