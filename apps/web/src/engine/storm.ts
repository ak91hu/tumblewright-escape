import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, cameraViewMatrix, dot, Fn, fract, length, Loop, max, min, mix, modelWorldMatrixInverse, mod, normalize, positionGeometry, positionLocal, positionWorld, sin, smoothstep, texture3D, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { BEACON, boltPaths, FIRE, OFFICE_SUN, rng, toWorld } from '@tumblewright/scene';
import { useSettings } from '../settings';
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
    // Below 1: the pass for reflections takes only what is fully opaque for a surface.
    return vec4(glow, 0.99);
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

/** Many small quads with four random numbers each. */
function swarm(count: number, seed: number, m: THREE.Material) {
  const g = new THREE.PlaneGeometry(1, 1), r = rng(seed), mesh = new THREE.InstancedMesh(g, m, count);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new THREE.Matrix4());
  g.setAttribute('drop', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => r()), 4));
  mesh.frustumCulled = false;
  return mesh;
}

/** Dust that shows where the sun shines into the rooms. `drift` stops it for players who want less motion. */
export function dust(count: number, drift: N) {
  const m: N = new THREE.MeshLambertNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), mesh = swarm(count, 83, m), a: N = attribute('drop', 'vec4'), box: N = vec3(7, 2.75, 7), t: N = drift;
  const moved: N = a.xyz.mul(box).add(vec3(sin(t.mul(0.13).add(a.w.mul(40))).mul(0.3), t.mul(a.w.mul(0.012).add(0.006)).negate(), sin(t.mul(0.1).add(a.x.mul(50))).mul(0.3)));
  const origin: N = vec3(cameraPosition.x.sub(3.5), 0.06, cameraPosition.z.sub(3.5)), p: N = origin.add(mod(moved.sub(origin), box)).toVar(), away: N = length(cameraPosition.sub(p)).toVar();
  const view: N = normalize(cameraPosition.sub(p)), side: N = normalize((vec3(0, 1, 0) as N).cross(view)) as N, size: N = a.w.mul(a.w).mul(0.0022).add(0.0012).add(away.mul(0.0006));
  m.positionNode = p.add(side.mul(positionGeometry.x.mul(size))).add(view.cross(side).mul(positionGeometry.y.mul(size)));
  m.normalNode = cameraViewMatrix.mul(vec4(...new THREE.Vector3(...toWorld(OFFICE_SUN.dir)).normalize().negate().toArray(), 0)).xyz;
  m.colorNode = vec3(4.5, 4.2, 3.7);
  m.opacityNode = smoothstep(0.5, 0.1, length(uv().sub(0.5))).mul(smoothstep(3.5, 2, away)).mul(smoothstep(0.25, 0.7, away)).mul(0.08);
  mesh.receiveShadow = true;
  mesh.renderOrder = 6;
  return mesh;
}

/** Where drops hit the ground around the player: a short crown of water. */
function splashes(count: number) {
  const m: N = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), mesh = swarm(count, 47, m), a: N = attribute('drop', 'vec4');
  const beat: N = time.mul(a.w.mul(0.9).add(2.1)).add(a.z.mul(7)), age: N = fract(beat).toVar(), turn: N = beat.sub(age), box: N = vec2(15, 15), origin: N = cameraPosition.xz.sub(7.5);
  const spot: N = origin.add(mod(vec2(fract(a.x.add(turn.mul(0.618))), fract(a.y.add(turn.mul(0.755)))).mul(box).sub(origin), box)).toVar(), p: N = vec3(spot.x, 0.012, spot.y), away: N = length(cameraPosition.sub(p));
  const side: N = normalize((vec3(0, 1, 0) as N).cross(cameraPosition.sub(p))), wide: N = age.mul(0.04).add(0.012).mul(a.w.mul(0.7).add(0.5)), high: N = sin(age.mul(3.1416)).mul(0.026).mul(a.w.mul(0.8).add(0.5));
  m.positionNode = p.add(side.mul(positionGeometry.x.mul(wide))).add(vec3(0, (positionGeometry.y as N).add(0.5).mul(high), 0) as N);
  const q: N = uv(), crown: N = smoothstep(0.5, 0.1, q.x.sub(0.5).abs()).mul(smoothstep(1, 0, q.y)).mul(smoothstep(0, 0.15, q.y));
  m.colorNode = vec3(0.34, 0.37, 0.41).mul(skies.storm.gain).add(ember(positionWorld).mul(0.5));
  m.opacityNode = crown.mul(age.oneMinus()).mul(openSky(positionWorld)).mul(smoothstep(7.4, 5, away)).mul(0.38);
  mesh.renderOrder = 5;
  return mesh;
}

/** Light of the burning car on things that float in the air. */
const ember = (p: N): N => { const d: N = length(p.sub(vec3(...toWorld([FIRE[0], FIRE[1], 1.4])))); return vec3(1, 0.5, 0.17).mul(d.mul(d).mul(0.16).add(1.2).reciprocal()).mul(3.2); };
/** Rain falls everywhere but in the building and under its canopy. */
const openSky = (p: N): N => smoothstep(-0.9, -0.5, p.x).mul(max(smoothstep(5.7, 5.9, p.y), max(smoothstep(5.2, 5.6, p.x), max(smoothstep(11.9, 12.3, p.z), smoothstep(-3.9, -4.3, p.z)))));

/** Streaks of rain in a box that follows the camera; they never fall inside the building. */
function rain(count: number) {
  const m: N = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), mesh = swarm(count, 5, m);
  const a: N = attribute('drop', 'vec4'), box: N = vec3(26, 13, 26), fall: N = time.mul(a.w.mul(2.5).add(8.2));
  const moved: N = a.xyz.mul(box).add(vec3(fall.mul(0.09), fall.negate(), fall.mul(0.05))), origin: N = cameraPosition.sub(box.mul(0.5)), p: N = origin.add(mod(moved.sub(origin), box)).toVar();
  const view: N = normalize(cameraPosition.sub(p)), axis: N = normalize(vec3(0.09, -1, 0.05)), side: N = normalize(axis.cross(view)), distance: N = length(cameraPosition.sub(p));
  m.positionNode = p.add(side.mul(positionGeometry.x).mul(distance.mul(0.0008).add(0.0008))).add(axis.mul(positionGeometry.y).mul(a.w.mul(a.w).mul(0.5).add(0.18)));
  // A drop is a lens: it shows the sky faintly and the fire strongly, and every one of them a little differently.
  m.colorNode = vec3(0.24, 0.27, 0.31).mul(skies.storm.gain).add(ember(positionWorld));
  m.opacityNode = smoothstep(0.5, 0, positionGeometry.y.abs()).mul(openSky(positionWorld)).mul(smoothstep(0.35, 1.8, distance)).mul(a.w.mul(0.12).add(0.04));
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
  /** Reduced motion replaces the flash with a slow, dim glow, and the beacon shines steadily. */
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
    this.group.add(...this.#bolts, flames([14, 20, 28][level]), sparks([60, 140, 240][level]), rain([2600, 7000, 14000][level]), ...(level === 2 ? [splashes(900)] : []),
      smoke([FIRE[0], FIRE[1], 2.2], [14, 26, 40][level], 15, [14, 5], [1.3, 7.5], 0.055, [0.03, 0.028, 0.027], 0.62),
      smoke([50, 215, 4], [10, 16, 22][level], 110, [105, 40], [22, 74], 0.008, [0.028, 0.028, 0.03], 0.5),
      smoke([4, 66, 38], [8, 12, 18][level], 60, [55, 22], [7, 34], 0.013, [0.026, 0.026, 0.028], 0.55),
      // Haze over the wet road between the wrecks and the ruins.
      smoke([16, 40, 0.5], [6, 9, 14][level], 7, [16, 4], [15, 26], 0.018, [0.075, 0.082, 0.09], 0.3));
  }

  /** The first strike comes as the player steps outside. */
  strike(strong = 1) { this.#flash = 0; this.#strong = strong; this.#bolt = (this.#bolt + 1) % this.#bolts.length; this.onThunder?.(strong > 1 ? 2 : 2.4 + this.#random() * 2.5, strong); this.#next = 8 + this.#random() * 12; }

  /** `inside`: the player is still in the lobby. The strike at the door must not follow another one, or there would be more than three flashes in a second. */
  update(dt: number, t: number, inside: boolean) {
    this.gentle = useSettings.getState().reduceMotion;
    if (inside) this.#next = Math.max(this.#next, 2);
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
    const on = this.gentle ? 0.47 : (t % 1.3) / 1.3 < 0.45 ? 1 : 0.04;
    this.beacon.intensity = 22 * on;
    if (this.#beaconLens) this.#beaconLens.emissiveIntensity = 9 * on;
  }
}
