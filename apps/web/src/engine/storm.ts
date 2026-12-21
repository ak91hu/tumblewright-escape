import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, cameraViewMatrix, dot, Fn, fract, length, Loop, max, min, mix, modelWorldMatrixInverse, mod, normalize, positionGeometry, positionLocal, positionWorld, sin, smoothstep, texture3D, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { BEACON, boltPaths, FIRE, rng, toWorld } from '@tumblewright/scene';
import { noise, rooms, skies } from './materials';

type N = any;

let volume: THREE.Data3DTexture | undefined;
/** Small tileable 3D noise for flames. */
function cloud() {
  if (volume) return volume;
  const n = 32, data = new Uint8Array(n ** 3), r = rng(77);
  for (const [cells, amp] of [[4, 120], [8, 75], [16, 45]]) {
    const lattice = Float32Array.from({ length: cells ** 3 }, () => r()), k = cells / n, at = (x: number, y: number, z: number) => lattice[(x % cells) + cells * ((y % cells) + cells * (z % cells))];
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [ix, iy, iz] = [x * k, y * k, z * k].map(Math.floor), s = (v: number) => v * v * (3 - 2 * v), fx = s(x * k - ix), fy = s(y * k - iy), fz = s(z * k - iz), l = (a: number, b: number, t: number) => a + (b - a) * t;
      data[x + n * (y + n * z)] += amp * l(l(l(at(ix, iy, iz), at(ix + 1, iy, iz), fx), l(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), fx), fy), l(l(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), fx), l(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), fx), fy), fz);
    }
  }
  volume = new THREE.Data3DTexture(data, n, n, n);
  volume.format = THREE.RedFormat;
  volume.magFilter = volume.minFilter = THREE.LinearFilter;
  volume.wrapS = volume.wrapT = volume.wrapR = THREE.RepeatWrapping;
  volume.unpackAlignment = 1;
  volume.needsUpdate = true;
  return volume;
}

/** Flames in the burning car: a short ray march through a box. */
function flames(steps: number) {
  const size = new THREE.Vector3(2, 2.9, 3.4), m: N = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending });
  const box = vec3(size.x / 2, size.y / 2, size.z / 2);
  m.colorNode = Fn(() => {
    const eye: N = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz.toVar(), dir: N = normalize(positionLocal.sub(eye)).toVar();
    const a: N = box.negate().sub(eye).div(dir), b: N = box.sub(eye).div(dir), lo: N = min(a, b), hi: N = max(a, b), near: N = max(max(lo.x, max(lo.y, lo.z)), 0).toVar(), far: N = min(hi.x, min(hi.y, hi.z)).toVar();
    const stride: N = far.sub(near).div(steps).toVar(), glow: N = vec3(0).toVar(), at: N = near.add(stride.mul(fract(sin(dot(uv(), vec2(12.99, 78.23)).add(time)).mul(43758.5)))).toVar();
    Loop(steps, () => {
      const p: N = eye.add(dir.mul(at)).toVar(), h: N = p.y.div(size.y).add(0.5).toVar(), lick: N = (texture3D(cloud()) as N).sample(vec3(p.x.mul(0.36), p.y.mul(0.26).sub(time.mul(0.62)), p.z.mul(0.36))).r.toVar();
      const fine: N = (texture3D(cloud()) as N).sample(vec3(p.x.mul(0.9), p.y.mul(0.6).sub(time.mul(1.1)), p.z.mul(0.9))).r;
      const r: N = length(vec2(p.x.div(0.85), p.z.div(1.5))).div(h.mul(0.72).oneMinus().max(0.05)), body: N = smoothstep(1, 0.15, r).mul(h.oneMinus()).mul(smoothstep(0, 0.07, h));
      const f: N = smoothstep(0.16, 0.6, body.mul(lick.mul(1.25).add(fine.mul(0.5)).add(0.12))).toVar();
      glow.addAssign(mix(vec3(1, 0.2, 0.02), vec3(1, 0.6, 0.18), f).mul(f).mul(stride).mul(7));
      at.addAssign(stride);
    });
    return vec4(glow, 1);
  })();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), m);
  mesh.position.set(...toWorld([FIRE[0], FIRE[1], FIRE[2] + size.y / 2 - 0.25]));
  mesh.renderOrder = 4;
  return mesh;
}

/** Soft sprites that rise and drift; used for the smoke of the car and the plume behind the park. */
function smoke(at: [number, number, number], count: number, height: number, lean: [number, number], size: [number, number], rate: number, color: [number, number, number], opacity: number) {
  const g = new THREE.PlaneGeometry(1, 1), seeds = Float32Array.from({ length: count * 3 }, (_, i) => (i % 3 === 0 ? Math.floor(i / 3) / count : rng(i)())), m: N = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const mesh = new THREE.InstancedMesh(g, m, count);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new THREE.Matrix4());
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 3));
  const s: N = attribute('seed', 'vec3'), age: N = fract(time.mul(rate).add(s.x)), view: N = cameraViewMatrix, side: N = vec3(view.element(0).x, view.element(1).x, view.element(2).x), up: N = vec3(view.element(0).y, view.element(1).y, view.element(2).y);
  const centre: N = vec3(at[0], at[2], -at[1]).add(vec3(age.mul(age).mul(lean[0]).add(s.y.sub(0.5).mul(size[0])), age.mul(height), age.mul(age).mul(-lean[1]).add(s.z.sub(0.5).mul(size[0])))), w: N = mix(size[0], size[1], age);
  m.positionNode = centre.add(side.mul(positionGeometry.x.mul(w))).add(up.mul(positionGeometry.y.mul(w)));
  const n: N = noise(uv().mul(0.35).add(s.yz)), soft: N = smoothstep(0.5, 0.08, length(uv().sub(0.5)));
  m.colorNode = vec3(...color).mul(n.r.mul(0.8).add(0.6)).add(vec3(0.5, 0.18, 0.04).mul(smoothstep(0.16, 0, age)).mul(0.6));
  m.opacityNode = soft.mul(smoothstep(0.25, 0.7, n.g.mul(0.5).add(n.r.mul(0.5)))).mul(smoothstep(0, 0.08, age)).mul(smoothstep(1, 0.45, age)).mul(opacity);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** Sparks that the draught carries out of the burning car: they rise in spirals, cool from yellow to red and go out. */
function sparks(count: number) {
  const g = new THREE.PlaneGeometry(1, 1), r = rng(29), m: N = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), mesh = new THREE.InstancedMesh(g, m, count);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new THREE.Matrix4());
  g.setAttribute('spark', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => r()), 4));
  const a: N = attribute('spark', 'vec4'), age: N = fract(time.mul(a.w.mul(0.14).add(0.13)).add(a.x)).toVar(), turn: N = a.y.mul(6.3).add(age.mul(a.z.mul(9).add(3))), reach: N = age.mul(a.z.mul(1.5).add(0.5)).add(0.35);
  const p: N = (vec3(...toWorld([FIRE[0], FIRE[1], FIRE[2] + 0.5])) as N).add(vec3((sin(turn) as N).mul(reach).add(age.mul(age).mul(5.5)), age.mul(a.w.mul(5.5).add(3.5)), (sin(turn.add(1.57)) as N).mul(reach).sub(age.mul(age).mul(1.6)))).toVar();
  const view: N = normalize(cameraPosition.sub(p)), side: N = normalize((vec3(0, 1, 0) as N).cross(view) as N), size: N = a.y.mul(0.012).add(0.012).mul(length(cameraPosition.sub(p)).mul(0.02).add(0.85));
  m.positionNode = p.add(side.mul(positionGeometry.x.mul(size))).add(view.cross(side).mul(positionGeometry.y.mul(size).mul(1.8)));
  m.colorNode = mix(vec3(1, 0.62, 0.2), vec3(1, 0.16, 0.02), smoothstep(0.1, 0.8, age)).mul(sin(time.mul(a.z.mul(14).add(9)).add(a.x.mul(40))).mul(0.35).add(0.9)).mul(7);
  m.opacityNode = smoothstep(0.5, 0.1, length(uv().sub(0.5))).mul(smoothstep(0, 0.04, age)).mul(smoothstep(1, 0.55, age));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Streaks of rain in a box that follows the camera; they never fall inside the building. */
function rain(count: number) {
  const g = new THREE.PlaneGeometry(1, 1), r = rng(5), m: N = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), mesh = new THREE.InstancedMesh(g, m, count);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new THREE.Matrix4());
  g.setAttribute('drop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => r()), 4));
  const a: N = attribute('drop', 'vec4'), box: N = vec3(26, 13, 26), fall: N = time.mul(a.w.mul(2.5).add(8.2));
  const moved: N = a.xyz.mul(box).add(vec3(fall.mul(0.09), fall.negate(), fall.mul(0.05))), origin: N = cameraPosition.sub(box.mul(0.5)), p: N = origin.add(mod(moved.sub(origin), box)).toVar();
  const view: N = normalize(cameraPosition.sub(p)), axis: N = normalize(vec3(0.09, -1, 0.05)), side: N = normalize(axis.cross(view)), distance: N = length(cameraPosition.sub(p));
  m.positionNode = p.add(side.mul(positionGeometry.x).mul(distance.mul(0.0011).add(0.0012))).add(axis.mul(positionGeometry.y).mul(a.w.mul(0.16).add(0.2)));
  const open: N = smoothstep(-0.9, -0.5, positionWorld.x).mul(max(smoothstep(5.7, 5.9, positionWorld.y), max(smoothstep(5.2, 5.6, positionWorld.x), max(smoothstep(11.9, 12.3, positionWorld.z), smoothstep(-3.9, -4.3, positionWorld.z)))));
  m.colorNode = vec3(0.3, 0.33, 0.37).mul(skies.storm.gain);
  m.opacityNode = smoothstep(0.5, 0.1, positionGeometry.y.abs()).mul(open).mul(smoothstep(0.35, 1.4, distance)).mul(0.26);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

function bolt(seed: number) {
  const pos: number[] = [], idx: number[] = [], across = new THREE.Vector3(0.9, 0, 0.45).normalize();
  for (const { points, radius } of boltPaths(seed)) points.forEach((p, i) => {
    const c = new THREE.Vector3(...toWorld(p)), w = radius * (1 - (0.5 * i) / points.length) * 1.7;
    pos.push(...c.clone().addScaledVector(across, w).toArray(), ...c.addScaledVector(across, -w).toArray());
    if (i) { const q = pos.length / 3 - 4; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
  });
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** Rain, fire, smoke, the beacon and the lightning of the last scene. */
export class Storm {
  group = new THREE.Group();
  fire = new THREE.PointLight(0xffa35c, 0, 34, 1.7);
  beacon = new THREE.PointLight(0xff8a1a, 0, 13, 1.9);
  #bolts: THREE.Mesh[];
  #sky: THREE.DirectionalLight;
  #beaconLens?: THREE.MeshStandardNodeMaterial;
  #glow = uniform(0);
  #next = 5;
  #flash = -1;
  #strong = 1;
  #bolt = 0;
  #random = rng(901);
  onThunder?: (delay: number, strength: number) => void;
  /** Reduced motion replaces the flash with a slow, dim glow. */
  gentle = false;

  constructor(sky: THREE.DirectionalLight, level: 0 | 1 | 2, beaconLens?: THREE.MeshStandardNodeMaterial) {
    this.#sky = sky;
    this.#beaconLens = beaconLens;
    const m: N = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, fog: false });
    m.colorNode = vec3(0.82, 0.87, 1).mul(this.#glow).mul(9);
    m.opacityNode = this.#glow.clamp(0, 1);
    this.#bolts = [23, 41, 67].map((seed) => { const mesh = new THREE.Mesh(bolt(seed), m); mesh.visible = false; return mesh; });
    this.fire.position.set(...toWorld([FIRE[0] - 0.3, FIRE[1] - 0.3, 1.7]));
    this.beacon.position.set(...toWorld([BEACON[0], BEACON[1] - 0.3, BEACON[2] + 0.1]));
    this.group.add(...this.#bolts, flames([14, 20, 28][level]), sparks([60, 140, 240][level]), rain([2600, 7000, 14000][level]),
      smoke([FIRE[0], FIRE[1], 2.2], [14, 26, 40][level], 15, [14, 5], [1.3, 7.5], 0.055, [0.03, 0.028, 0.027], 0.62),
      smoke([50, 215, 4], [10, 16, 22][level], 110, [105, 40], [22, 74], 0.008, [0.028, 0.028, 0.03], 0.5),
      smoke([4, 66, 38], [8, 12, 18][level], 60, [55, 22], [7, 34], 0.013, [0.026, 0.026, 0.028], 0.55),
      // Haze over the wet road between the wrecks and the ruins.
      smoke([16, 40, 0.5], [6, 9, 14][level], 7, [16, 4], [15, 26], 0.018, [0.075, 0.082, 0.09], 0.3));
  }

  /** The first strike comes as the player steps outside. */
  strike(strong = 1) { this.#flash = 0; this.#strong = strong; this.#bolt = (this.#bolt + 1) % this.#bolts.length; this.onThunder?.(strong > 1 ? 2 : 2.4 + this.#random() * 2.5, strong); this.#next = 8 + this.#random() * 12; }

  update(dt: number, t: number) {
    if ((this.#next -= dt) < 0) this.strike(0.6 + 0.4 * this.#random());
    let f = 0;
    if (this.#flash >= 0) {
      this.#flash += dt;
      const a = this.#flash;
      // Two pulses within 1.5 s: far below three flashes per second.
      f = this.gentle ? 0.16 * Math.sin(Math.min(1, a / 1.6) * Math.PI) : Math.exp(-a * 7) + (a > 0.34 ? 0.55 * Math.exp(-(a - 0.34) * 3.6) : 0);
      if (a > 1.8) this.#flash = -1;
    }
    f *= this.#strong;
    this.#glow.value = f;
    this.#bolts.forEach((b, i) => { b.visible = f > 0.02 && i === this.#bolt && !this.gentle; });
    skies.storm.gain.value = 1 + f * 1.7;
    rooms.street.gain.value = 1 + f * 1.5;
    this.#sky.intensity = 0.12 + f * 1.2;
    const flicker = 0.82 + 0.1 * Math.sin(t * 11.3) + 0.08 * Math.sin(t * 7.1 + 1.3) + 0.06 * Math.sin(t * 23.7);
    this.fire.intensity = 74 * flicker;
    const on = (t % 1.3) / 1.3 < 0.45 ? 1 : 0.04;
    this.beacon.intensity = 22 * on;
    if (this.#beaconLens) this.#beaconLens.emissiveIntensity = 9 * on;
  }
}
