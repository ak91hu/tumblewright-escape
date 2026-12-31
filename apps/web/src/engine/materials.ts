import * as THREE from 'three/webgpu';
import {
  abs, atan, cameraPosition, clearcoatRoughness, dot, exp, float, floor, Fn, fract, fwidth, length, materialColor, materialRoughness, max, min, mix, normalize, normalViewGeometry, normalWorld, normalMap, normalWorldGeometry, output, property,
  pmremTexture, positionWorld, pow, reflect, roughness, sin, smoothstep, step, texture, texture3D, time, transformNormalToView, uniform, uv, vec2, vec3, vec4, vertexColor,
} from 'three/tsl';
import { OFFICE_SUN, OFFICE_VIEW, SOAKED, skyRadiance, surface, surfaceRange, toWorld, type MaterialName, type StageName, type RGB, type SunSetup, type Surface, type V3, VOLUMES } from '@tumblewright/scene';
import { unpack } from './baked';
import { leafTextures, surfaceTextures } from './ktx';
import { noiseTexture, slopeTexture } from './textures';

// The node graph is dynamic; its public typings do not describe swizzles and operators completely.
type N = any;

/**
 * A value that differs between materials. Everything of this kind has to be a uniform: materials of the same structure
 * then produce the same shader text and share one compiled program. Written as constants, every surface would need a
 * program of its own, and the start would take several times as long.
 */
const own = (v: number | RGB): N => (typeof v === 'number' ? uniform(v) : uniform(new THREE.Vector3(...v)));

/** How much of a mirror a pixel is, 0 to 1. The picture itself is searched for what shows in it (post.ts). */
export const gloss: N = property('float', 'Gloss');
/** Its smooth normal: water and glass lie over the grain of what they cover. */
export const facet: N = property('vec3', 'Facet');
export const glossy = (color: N, share: N, normal: N = normalViewGeometry): N => Fn(() => { gloss.assign(share); facet.assign(normal); return color; })();

const half = (data: Uint16Array<ArrayBuffer>, x: number, y: number, z: number) => {
  const t = new THREE.Data3DTexture(data, x, y, z);
  t.format = THREE.RGBAFormat;
  t.type = THREE.HalfFloatType;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
};
const EMPTY = half(new Uint16Array(4), 1, 1, 1);

/**
 * The light of one place: a baked picture for the large surfaces, baked probes for everything else, and a baked reflection. All values are uniforms, so a
 * moving object can walk from one room into another without a new shader.
 */
export class Room {
  #r: N = texture3D(EMPTY); #g: N = texture3D(EMPTY); #b: N = texture3D(EMPTY);
  #min = uniform(new THREE.Vector3()); #size = uniform(new THREE.Vector3(1, 1, 1)); #res = uniform(new THREE.Vector3(1, 1, 1));
  #mean = uniform(1);
  /** 1 fades to the light of the sky outside of the probe volume. */
  #fade = uniform(0);
  #at = uniform(new THREE.Vector3()); #boxMin = uniform(new THREE.Vector3(-1e4, -1e4, -1e4)); #boxMax = uniform(new THREE.Vector3(1e4, 1e4, 1e4));
  /** Lightning lifts all ambient light for a moment. */
  gain = uniform(1);
  #environment?: THREE.Texture;
  #nodes: N[] = [];
  readonly probes: boolean;
  /** Irradiance on the large surfaces, over their second texture coordinates. Set before the materials are made. */
  lightmap?: THREE.Texture;
  static #count = 0;
  readonly id = Room.#count++;
  constructor(probes: boolean) { this.probes = probes; }

  setProbes(stage: StageName, { textures, mean }: ProbeSet) {
    const { min: lo, max: hi, res } = VOLUMES[stage];
    [this.#r.value, this.#g.value, this.#b.value] = textures;
    this.#min.value.set(...lo);
    this.#size.value.set(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    this.#res.value.set(...res);
    this.#mean.value = mean;
    this.#fade.value = stage === 'street' ? 1 : 0;
  }
  /** Reflections are projected onto this box, seen from the capture point. */
  setBox(at: V3, lo: V3, hi: V3) {
    this.#at.value.set(...toWorld(at));
    this.#boxMin.value.set(lo[0], lo[2], -hi[1]);
    this.#boxMax.value.set(hi[0], hi[2], -lo[1]);
  }
  set environment(t: THREE.Texture) { this.#environment = t; for (const n of this.#nodes) n.value = t; }
  get environment() { return this.#environment!; }
  copy(o: Room) {
    for (const [a, b] of [[this.#r, o.#r], [this.#g, o.#g], [this.#b, o.#b]]) a.value = b.value;
    for (const [a, b] of [[this.#min, o.#min], [this.#size, o.#size], [this.#res, o.#res], [this.#at, o.#at], [this.#boxMin, o.#boxMin], [this.#boxMax, o.#boxMax]]) a.value.copy(b.value);
    this.#mean.value = o.#mean.value; this.#fade.value = o.#fade.value; this.gain.value = o.gain.value;
    if (o.#environment) this.environment = o.#environment;
  }

  #lookup(direction: N, rough: N): N {
    const node: N = pmremTexture(this.#environment ?? placeholder!, direction, rough);
    this.#nodes.push(node);
    return node;
  }
  radiance(normal: N, rough: N): N {
    const view = normalize(positionWorld.sub(cameraPosition)), r: N = normalize(mix(reflect(view, normal), normal, pow(rough, 4))).toVar();
    const safe: N = r.add(step(abs(r), vec3(1e-4)).mul(1e-4)).toVar();
    const t: N = max(this.#boxMin.sub(positionWorld).div(safe), this.#boxMax.sub(positionWorld).div(safe)).toVar();
    const near: N = max(min(t.x, min(t.y, t.z)), 0);
    return this.#lookup(positionWorld.add(r.mul(near)).sub(this.#at), rough).mul(this.gain);
  }
  /** Irradiance from first-order spherical harmonics, and how much of it comes from the probes. */
  irradiance(normal: N): N {
    const n: N = vec3(normal.x, normal.z.negate(), normal.y).toVar();
    if (!this.probes) return vec4(this.#lookup(normal, float(1)).mul(Math.PI), 1);
    const p: N = vec3(positionWorld.x, positionWorld.z.negate(), positionWorld.y).add(n.mul(0.12)).sub(this.#min).div(this.#size).toVar();
    const h: N = vec3(0.5).div(this.#res), q: N = p.clamp(h, h.oneMinus()).toVar();
    // The non-linear reconstruction stays positive opposite a strong light, e.g. on the ceiling next to a lamp.
    const channel = (sh: N): N => {
      const r1: N = sh.xyz.mul(0.5), len: N = length(r1).add(1e-5).toVar(), r: N = min(len.div(max(sh.w, 1e-5)), 0.95).toVar(), u: N = dot(r1.div(len), n).mul(0.5).add(0.5);
      const e: N = r.mul(2).add(1).toVar(), a: N = r.oneMinus().div(r.add(1)).toVar();
      return sh.w.mul(a.add(a.oneMinus().mul(e.add(1)).mul(pow(max(u, 1e-4), e))));
    };
    const light: N = vec3(channel(this.#r.sample(q).toVar()), channel(this.#g.sample(q).toVar()), channel(this.#b.sample(q).toVar())).mul(this.gain);
    const d: N = min(p, p.oneMinus()).mul(this.#size), weight: N = mix(1, smoothstep(-0.3, 0.5, min(d.x, min(d.y, d.z))), this.#fade);
    return vec4(light, weight);
  }
  /** The same from the baked picture. It knows no direction, so bumps only darken a little. */
  mapped(normal: N): N {
    return vec4(texture(this.lightmap!, uv(1)).rgb.mul(this.gain).mul(dot(normal, normalWorldGeometry).clamp(0.4, 1)), 1);
  }
  /** Reflections fade where little light arrives; this stands in for specular occlusion. */
  shade(light: N): N { return this.probes ? dot(light, vec3(0.3, 0.5, 0.2)).div(this.#mean).clamp(0.12, 1.25) : float(1); }
}

/** Feeds the light of a room into the lighting model of a material. */
class RoomLightNode extends (THREE as N).LightingNode {
  static get type() { return 'RoomLightNode'; }
  room: Room; outside?: Room; reflection: number; diffuseOnly: boolean; mapped: boolean;
  constructor(room: Room, outside?: Room, reflection = 1, diffuseOnly = false, mapped = false) { super(); this.mapped = mapped; this.room = room; this.outside = outside; this.reflection = reflection; this.diffuseOnly = diffuseOnly; }
  setup(builder: N) {
    const { context } = builder, light: N = (this.mapped ? this.room.mapped(normalWorld) : this.room.irradiance(normalWorld)).toVar();
    const diffuse: N = this.outside && !this.mapped ? mix(this.outside.irradiance(normalWorld).rgb, light.rgb, light.w) : light.rgb;
    if (this.diffuseOnly) { context.irradiance.addAssign(diffuse); return; }
    context.iblIrradiance.addAssign(diffuse);
    const shade: N = this.room.shade(light.rgb).mul(own(this.reflection)).toVar();
    context.radiance.addAssign(this.room.radiance(normalWorld, roughness).mul(shade));
    const coat = context.lightingModel.clearcoatRadiance;
    if (coat) coat.addAssign(this.room.radiance(normalWorldGeometry, clearcoatRoughness).mul(shade));
  }
}
export function lit<M extends THREE.NodeMaterial>(material: M, room: Room, outside?: Room, reflection = 1, diffuseOnly = false, mapped = false): M {
  // Materials that differ only in their room must not share a shader, or all of them get the light of the first room.
  const key = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${key()}/${room.id}/${outside?.id}/${mapped}`;
  (material as N).setupLightMap = () => new RoomLightNode(room, outside, reflection, diffuseOnly, mapped);
  return material;
}

// ------------------------------------------------------------------ rooms
export const rooms = { office: new Room(true), stairs: new Room(true), sorting: new Room(true), suite: new Room(true), dispatch: new Room(true), studio: new Room(true), canteen: new Room(true), street: new Room(true) } satisfies Record<StageName, Room>;
export const skies = { day: new Room(false), storm: new Room(false) };
/** Follows the robot and other moving things. */
export const moving = new Room(true);

/** Edge length of a face of the prefiltered reflections: a quarter of the width of the panoramas. */
const CUBE = 256;
let placeholder: THREE.Texture | undefined;
let filter: N;
/**
 * Prefilters a sky or the panorama of a room for reflections. The generator of this three.js version switches the renderer to
 * its own target and leaves it there; without the restore every later frame would miss the canvas.
 */
export function prefilter(renderer: THREE.WebGPURenderer, source: THREE.Texture): THREE.Texture {
  const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
  filter ??= new (THREE as N).PMREMGenerator(renderer);
  try { return (source.mapping === THREE.EquirectangularReflectionMapping ? filter.fromEquirectangular(source) : filter.fromCubemap(source)).texture; }
  finally { renderer.setRenderTarget(target, face, level); }
}
/** Needs the renderer once: every material starts with an empty reflection of the final size. */
export function prepareRooms(renderer: THREE.WebGPURenderer) {
  if (placeholder) return;
  const target = new (THREE as N).CubeRenderTarget(CUBE, { type: THREE.HalfFloatType });
  placeholder = prefilter(renderer, target.texture);
  for (const r of [...Object.values(rooms), ...Object.values(skies), moving]) r.environment = placeholder;
}

// ------------------------------------------------------------------ shared shader parts
let noiseNode: THREE.Texture | undefined;
/** Tileable noise: r large and soft, g medium, b fine, a scratches. Cheaper to compile than noise in the shader. */
export const noise = (at: N): N => texture((noiseNode ??= noiseTexture()), at);
let slopeNode: THREE.Texture | undefined;
/** Standard and High draw what only shows within arm's reach: a second, finer grain, scratches, dirt over the floor. */
export let near = false;
export const closeUp = (on: boolean) => { near = on; };
/** Colour, roughness and bumps of plaster, plastic, concrete and similar surfaces, from the shared noise maps. */
function grain(m: N, s: Surface, card: boolean): { color: N; rough: N } {
  const { m: tile, cells = 64, bump = 0.2 } = s.tex!, fineScale = cells / 2 / 128 / tile, at: N = uv().mul(own(fineScale)), large: N = noise(uv().mul(own(1 / tile))).r, t: N = noise(at).b.mul(0.62).add(large.mul(0.2)).add(0.09);
  const bumps = (p: N): N => texture((slopeNode ??= slopeTexture()), p).rg.sub(0.5);
  let slope: N = bumps(at), color: N = mix(own(s.c), own(s.c2 ?? s.c), t);
  if (near) slope = slope.add(bumps(at.mul(5.3).add(0.37)).mul(0.6));
  slope = slope.mul(own(bump * 0.85));
  if (near && card) {
    // The flutes inside the board press through its face, 7 mm apart; long fibres run across them.
    const u: N = uv().x.div(0.007), wave: N = u.mul(2 * Math.PI), seen: N = smoothstep(0.45, 0.12, fwidth(u)).toVar();
    slope = slope.add(vec2((sin(wave) as N).mul(seen).mul(0.035), 0));
    color = color.mul((sin(wave.add(1.2)) as N).mul(seen).mul(0.022).add(1)).mul(noise(uv().mul(vec2(2.1, 11))).b.sub(0.5).mul(0.11).add(1));
  }
  m.normalNode = normalMap(vec3(slope.add(0.5), 1), vec2(1, 1));
  return { color, rough: large.mul(0.16).add(0.92).mul(own(s.rough)) };
}

/** Soaked share of the office carpet, 0 before the door bursts. */
export const flood = { reach: uniform(1) };

/** Animated rings of rain drops: returns the tilt of the water surface. */
export const ripples = /* @__PURE__ */ Fn(([p, strength]: N[]) => {
  const tilt: N = vec2(0).toVar();
  for (const [scale, seed, speed] of [[3.1, 0, 1.1], [4.7, 17.3, 1.45]]) {
    const q: N = p.mul(scale).add(seed).toVar(), cell: N = floor(q).toVar();
    const h: N = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))).mul(43758.5453)).toVar();
    const to: N = fract(q).sub(h.xy.mul(0.5).add(0.25)).toVar(), d: N = length(to).add(1e-4).toVar(), age: N = fract(time.mul(speed).add(h.z)).toVar(), ring: N = d.sub(age.mul(0.42)).toVar();
    tilt.addAssign(to.div(d).mul(sin(ring.mul(75)).mul(smoothstep(0.07, 0, abs(ring))).mul(age.oneMinus())));
  }
  return tilt.mul(strength);
});

/** Wear that every surface shares: uneven tone, dust on top, greasy patches on smooth materials. */
function wear(s: Surface, color: N, rough: N): { color: N; rough: N } {
  const p: N = uv(), a: N = noise(p.mul(0.37)).toVar(), b: N = noise(p.mul(1.9).add(0.31)), up: N = smoothstep(0.75, 0.98, normalWorldGeometry.y);
  const dust: N = up.mul(smoothstep(0.42, 0.8, a.g)).mul(own(s.rough < 0.6 ? 0.07 : 0.04));
  const tone: N = a.r.sub(0.5).mul(0.07).add(b.g.sub(0.5).mul(0.05)).mul(own((s.metal ?? 0) > 0.4 ? 0.35 : 1)).add(1);
  if (near) {
    // Scratches come in groups where things were pushed along; low on every upright face the floor has left its dirt.
    const scratch: N = smoothstep(0.6, 0.78, noise(p.mul(3.1).add(0.13)).a).mul(smoothstep(0.5, 0.72, b.g)).mul(own(s.rough > 0.25 && s.rough < 0.6 ? 0.14 : 0)).toVar();
    const below: N = positionWorld.y.min(0).div(3.3), foot: N = positionWorld.y.max(0).add(abs(fract(below.add(0.5)).sub(0.5)).mul(3.3));
    const dirt: N = smoothstep(0.2, 0, foot).mul(up.oneMinus()).mul(a.g.mul(0.5).add(0.1));
    color = color.mul(scratch.mul(0.7).add(1)).mul(dirt.mul(-0.55).add(1));
    rough = rough.add(scratch).add(dirt.mul(0.2));
  }
  const greasy = s.rough < 0.5, smudge: N = smoothstep(0.5, 0.78, b.r).mul(own(greasy ? 0.06 : 0)).add(a.a.sub(0.5).mul(0.05)).add(a.g.sub(0.5).mul(own(greasy ? 0 : 0.1)));
  return { color: mix(color.mul(tone), color.mul(0.6).add(vec3(0.15, 0.14, 0.125)), dust), rough: rough.add(smudge).add(dust).clamp(0.02, 1) };
}

const cache = new Map<string, THREE.NodeMaterial>();

/** Where a material is used: its room, and the sky that lights things outside. */
export interface Place { id: string; room: Room; sky: Room }
export const PLACES: Record<StageName | 'moving', Place> = {
  office: { id: 'office', room: rooms.office, sky: skies.day }, stairs: { id: 'stairs', room: rooms.stairs, sky: skies.day },
  sorting: { id: 'sorting', room: rooms.sorting, sky: skies.day }, suite: { id: 'suite', room: rooms.suite, sky: skies.day }, dispatch: { id: 'dispatch', room: rooms.dispatch, sky: skies.day }, studio: { id: 'studio', room: rooms.studio, sky: skies.day }, canteen: { id: 'canteen', room: rooms.canteen, sky: skies.day }, street: { id: 'street', room: rooms.street, sky: skies.storm }, moving: { id: 'moving', room: moving, sky: skies.day },
};
/** `mapped`: for geometry whose indirect light is in the baked picture of its place. */
export function material(name: MaterialName, place: Place, mapped = false): THREE.NodeMaterial {
  const id = `${place.id}/${name}${mapped ? '/mapped' : ''}`;
  let m = cache.get(id);
  if (!m) cache.set(id, (m = create(name, surface(name), place, mapped)));
  return m;
}

/** An autumn afternoon outside the windows: far things fade towards the sky over the horizon. */
const FAR = skyRadiance([1, 0, 0.01], OFFICE_VIEW);
function haze(m: N) {
  const far: N = length(cameraPosition.sub(positionWorld)).mul(0.011), o: N = output;
  m.outputNode = vec4(mix(o.rgb, vec3(...FAR), exp(far.mul(far).negate()).oneMinus()), o.a);
}

/** Paint that has come off along the edges: what shows below it, and how much of it. */
const WORN: Partial<Record<MaterialName, [RGB, number]>> = {
  anthracite: [[0.3, 0.3, 0.29], 0.75], cabinetGrey: [[0.2, 0.19, 0.175], 0.6], stairSteel: [[0.42, 0.4, 0.37], 0.9], fireDoor: [[0.3, 0.27, 0.24], 0.85], plastic: [[0.16, 0.16, 0.16], 0.4], laminate: [[0.3, 0.26, 0.2], 0.4], oak: [[0.5, 0.37, 0.22], 0.35],
  guardYellow: [[0.2, 0.19, 0.17], 0.8], panelGreen: [[0.3, 0.25, 0.17], 0.55], benchWood: [[0.5, 0.38, 0.25], 0.5], door: [[0.6, 0.58, 0.54], 0.45], leather: [[0.36, 0.2, 0.11], 0.5], plasticWhite: [[0.5, 0.48, 0.43], 0.4], enamelGreen: [[0.09, 0.08, 0.07], 0.7],
};
/** 1 on a rounded edge, 0 on a face: there the normal turns within a few millimetres. Edges thinner than a pixel stay as they are. */
const edge = (): N => { const step: N = length(fwidth(positionWorld)).toVar(); return smoothstep(110, 260, length(fwidth(normalWorldGeometry)).div(step.max(1e-6))).mul(smoothstep(0.0032, 0.0012, step)); };

/** Table tops on which cups have stood, and walls along which chairs and carts have scraped. */
const RINGED = new Set<MaterialName>(['laminate', 'oak', 'benchWood']), SCUFFED = new Set<MaterialName>(['wall', 'accent', 'plasterWarm', 'panelGreen', 'door']);
/** Dried coffee, 0 to 1: at most one ring in every square of 60 cm, with a gap where the cup was dry. */
function rings(): N {
  const p: N = positionWorld.xz.div(0.6), cell: N = p.floor().toVar(), roll = (n: number): N => fract(sin(cell.x.mul(127.1).add(cell.y.mul(311.7)).add(n)).mul(43758.5453));
  const off: N = fract(p).sub(vec2(roll(1), roll(2)).mul(0.7).add(0.15)).mul(0.6).toVar(), turn: N = atan(off.y, off.x).add(roll(3).mul(6.28));
  const line: N = smoothstep(0.0032, 0.0008, length(off).sub(0.038).abs()), broken: N = smoothstep(-0.75, 0.1, sin(turn).add(sin(turn.mul(3)).mul(0.3)));
  return line.mul(broken).mul(step(0.66, roll(4))).mul(smoothstep(0.95, 0.99, normalWorldGeometry.y));
}
/** Dark strokes at the height of castors and chair backs. */
function scuffs(): N {
  const along: N = positionWorld.x.add(positionWorld.z), storey: N = fract(positionWorld.y.div(3.3)).mul(3.3), band = (at: number, wide: number): N => exp(storey.sub(at).div(wide).pow(2).negate());
  const stroke: N = smoothstep(0.62, 0.8, noise(vec2(along.mul(0.55), storey.mul(9))).a), where: N = smoothstep(0.5, 0.68, noise(vec2(along.mul(0.21), 0.4)).r);
  return stroke.mul(where).mul(band(0.14, 0.09).add(band(0.86, 0.05).mul(0.7))).mul(smoothstep(0.5, 0.2, abs(normalWorldGeometry.y)));
}

/** Dry things that mirror the room. */
const GLOSS: Partial<Record<MaterialName, number>> = { screenOff: 1, epoxy: 0.45, parquet: 0.35, tileDark: 0.3, checker: 0.4, paleFloor: 0.35 };

function create(name: MaterialName, s: Surface, { id, room, sky }: Place, mapped: boolean): THREE.NodeMaterial {
  if (name === 'leaves') return foliage(sky);
  const soaked = id === 'office' && name === 'carpet', physical = Boolean(s.coat || s.rain || soaked);
  const m: N = physical ? new THREE.MeshPhysicalNodeMaterial() : new THREE.MeshStandardNodeMaterial();
  m.name = name;
  if (s.outdoor && sky === skies.day) haze(m);
  m.roughness = s.rough;
  m.metalness = s.metal ?? 0;
  m.color.setRGB(...s.c, THREE.LinearSRGBColorSpace);
  const plain = s.tex?.kind === 'noise';
  if (s.emit) { m.emissive.setRGB(...s.emit, THREE.LinearSRGBColorSpace); m.emissiveIntensity = s.emitPower ?? 0; }
  if (s.doubleSide) m.side = THREE.DoubleSide;
  // The side towards the sun casts the shadow. With the far side, light leaked in dashes along everything that touches a wall.
  if (id !== 'street') m.shadowSide = THREE.DoubleSide;
  if (s.coat) { m.clearcoat = s.coat; m.clearcoatRoughness = 0.08; }

  let color: N = (materialColor as N).rgb, rough: N = materialRoughness, mirror: N = name in GLOSS ? own(GLOSS[name]!) : undefined, over: N;
  if (plain) ({ color, rough } = grain(m, s, name === 'cardboard' || name === 'boxWhite'));
  else if (s.tex) {
    const t = surfaceTextures(name), range = surfaceRange(s), orm: N = texture(t.orm), between = ([lo, hi]: readonly [number, number] | readonly [RGB, RGB] | readonly number[], at: N): N => mix(own(lo), own(hi), at);
    m.normalMap = t.normal;
    color = between(range.color, texture(t.color).rgb);
    rough = between(range.rough, orm.g);
    m.aoNode = between(range.occlusion, orm.r);
  }
  if (name === 'blades') color = (vertexColor() as N).rgb;
  else if (name === 'weeds') color = tint();
  else if (name === 'crackedGlass') {
    const pane = cracked();
    ({ color, rough } = pane);
    m.opacityNode = pane.solid;
    m.alphaTest = 0.5;
  }
  else if (!s.emit) ({ color, rough } = wear(s, color, rough));
  const worn = near ? WORN[name] : undefined;
  if (worn) {
    // Hands, shoes and carts reach the edges first, but not everywhere alike.
    const p: N = uv(), bare: N = edge().mul(smoothstep(0.4, 0.62, noise(p.mul(2.3).add(0.21)).g.mul(0.6).add(noise(p.mul(9.7)).b.mul(0.4)))).mul(own(worn[1])).toVar();
    color = mix(color, own(worn[0]), bare);
    rough = mix(rough, 0.38, bare);
  }
  if (near && RINGED.has(name)) { const ring: N = rings().toVar(); color = color.mul(mix(vec3(1), vec3(0.62, 0.5, 0.38), ring.mul(0.75))); rough = rough.add(ring.mul(0.12)); }
  if (near && SCUFFED.has(name)) { const mark: N = scuffs().toVar(); color = color.mul(mark.mul(-0.6).add(1)); rough = mix(rough, 0.55, mark.mul(0.5)); }
  // Wiped with a sleeve, never cleaned.
  if (name === 'screenOff') color = color.add(smoothstep(0.42, 0.85, noise(uv().mul(vec2(1.1, 2.3)).add(positionWorld.xz.mul(0.4).floor().mul(0.31))).r).mul(0.012).add(0.003));
  if (name === 'stairPaint') {
    // Oil paint up to the yellow line, chalky distemper above it. Water ran down from the line and from the ceiling; here and there the paint has come off.
    const wall: N = smoothstep(0.5, 0.2, abs(normalWorldGeometry.y)), storey: N = fract(positionWorld.y.div(3.3)).mul(3.3).toVar(), oil: N = smoothstep(1.224, 1.216, storey).mul(wall).toVar();
    const along: N = positionWorld.x.add(positionWorld.z).toVar(), run: N = smoothstep(0.5, 0.74, noise(vec2(along.mul(0.17), 0.3)).r).mul(smoothstep(0.44, 0.8, noise(vec2(along.mul(0.83), positionWorld.y.mul(0.045))).g)).mul(smoothstep(-0.2, 1.9, storey.sub(noise(vec2(along.mul(0.61), 0.7)).g.mul(1.6)))).mul(wall), chips: N = noise(vec2(along, positionWorld.y).mul(0.42)).r.add(noise(vec2(along, positionWorld.y).mul(1.1)).g.sub(0.5).mul(0.16)).toVar();
    const gone: N = smoothstep(0.73, 0.75, chips).mul(wall).toVar(), rim: N = smoothstep(0.715, 0.735, chips).mul(gone.oneMinus()).mul(wall);
    color = mix(color, color.mul(vec3(0.44, 0.56, 0.53)), oil).mul(run.mul(-0.3).add(1)).mul(rim.mul(0.22).add(1));
    color = mix(color, vec3(0.36, 0.345, 0.32).mul(noise(vec2(along, positionWorld.y).mul(3.3)).b.mul(0.5).add(0.72)), gone);
    rough = mix(rough, 0.34, oil.mul(gone.oneMinus())).add(run.mul(0.08));
  }
  if (name === 'stairConcrete') {
    // Water still runs down the shaft: the landings are dark with it, and it stands where the screed is low.
    const p: N = vec2(positionWorld.x, positionWorld.z).add(positionWorld.y.mul(0.37)).toVar(), level: N = noise(p.mul(0.19)).r.mul(0.7).add(noise(p.mul(0.83)).g.mul(0.3)).toVar(), flat: N = smoothstep(0.9, 0.99, normalWorldGeometry.y);
    const damp: N = smoothstep(0.4, 0.54, level).mul(flat).toVar(), pool: N = smoothstep(0.545, 0.575, level).mul(flat).toVar();
    color = color.mul(mix(1, 0.58, damp)).mul(mix(1, 0.72, pool));
    rough = mix(rough.mul(mix(1, 0.62, damp)), 0.05, pool);
    m.normalNode = normalize(mix(m.normalNode, normalViewGeometry, pool));
    mirror = pool;
  }
  if (s.wet !== undefined) {
    // Everything that stood in the flood is dark and glossy up to an uneven tide mark.
    const tide: N = noise(positionWorld.xz.add(positionWorld.y.mul(0.3)).mul(0.6)).r.mul(0.14).add(own(s.wet - 0.05)), wet: N = smoothstep(-0.015, 0.16, tide.sub(positionWorld.y)).toVar();
    color = color.mul(mix(1, own(name === 'fireDoor' ? 0.7 : 0.46), wet));
    rough = mix(rough, rough.mul(0.45), wet);
  }
  if (s.rain !== undefined) {
    const p: N = vec2(positionWorld.x, positionWorld.z), bent: N = p.add(noise(p.mul(0.13)).rg.sub(0.5).mul(2)).add(noise(p.mul(0.5)).gr.sub(0.5).mul(0.4)), large: N = noise(bent.mul(0.052)).r.mul(0.8).add(noise(bent.mul(0.21).add(0.4)).r.mul(0.2)), edge: N = own(0.62 - 0.26 * s.rain);
    const puddle: N = smoothstep(edge, edge.add(0.035), large).mul(smoothstep(0.9, 0.99, normalWorldGeometry.y)).toVar(), ring: N = ripples(p, own(name === 'lobbyFloor' ? 0.02 : 0.17));
    color = color.mul(0.55).mul(mix(1, 0.7, puddle));
    rough = mix(rough.mul(0.55), 0.12, puddle);
    mirror = puddle;
    m.clearcoatNode = puddle.mul(0.65).add(0.35);
    m.clearcoatRoughnessNode = mix(0.22, 0.02, puddle);
    over = transformNormalToView(normalize(mix(normalWorldGeometry, vec3(ring.x, 1, ring.y), puddle)));
    m.clearcoatNormalNode = over;
  }
  if (soaked) {
    // flood.py, wet_floor(): soaked patches that thin out away from the door, with films of standing water on them.
    const p: N = vec2(positionWorld.x, positionWorld.z.negate()), away: N = length(p.sub(vec2(...SOAKED.centre)).div(vec2(...SOAKED.radii)));
    // The warp bends the straight edges of the noise lattice.
    const bent: N = p.add(noise(p.mul(0.19)).rg.sub(0.5).mul(1.5)).add(noise(p.mul(0.63)).gr.sub(0.5).mul(0.3)), v: N = noise(bent.mul(0.085).add(0.13)).r.sub(0.5).mul(0.62).add(0.5).mul(0.85).add(away.div(flood.reach.add(0.001)).oneMinus().clamp(0, 1).mul(0.62)).add(noise(p.mul(0.31)).g.mul(0.13)).add(noise(p.mul(1.3)).b.mul(0.035)).sub(0.05).toVar();
    const on: N = step(0.01, flood.reach).mul(smoothstep(1.05, 0.8, away)), wet: N = smoothstep(0.585, 0.685, v).mul(on).toVar(), film: N = smoothstep(0.69, 0.765, v).mul(on).toVar();
    color = color.mul(mix(1, 0.42, wet)).mul(mix(1, 0.6, film));
    rough = rough.sub(wet.mul(0.22));
    mirror = film;
    m.clearcoatNode = film;
    m.clearcoatRoughnessNode = float(0.02);
    m.clearcoatNormalNode = transformNormalToView(vec3(0, 1, 0));
  }
  // Fibres that stand up catch the light along the outline.
  if (s.tex?.kind === 'weave') color = color.mul(pow(abs(dot(normalize(cameraPosition.sub(positionWorld)), normalWorldGeometry)).oneMinus().max(0), 2.5).mul(2.2).add(1));
  // A tube of clear glass shows what it mirrors and little of its own.
  if (name === 'tubeGlass') color = color.mul(0.3);
  m.colorNode = mirror ? glossy(color, mirror, over) : color;
  m.roughnessNode = rough;
  if (s.glass) {
    m.transparent = true;
    m.side = THREE.DoubleSide;
    m.depthWrite = false;
    const facing: N = abs(dot(normalize(cameraPosition.sub(positionWorld)), normalWorldGeometry));
    m.opacityNode = mix(own(s.glass), own(Math.min(0.9, s.glass + 0.5)), pow(facing.oneMinus().max(0), name === 'tubeGlass' ? 1.8 : 4));
    if (name === 'glass' || name === 'wireGlass') {
      // Nobody has cleaned the panes for a while: the arcs of the last wipe, a grey film, and hands at the height of a hand.
      const p: N = uv(), arcs: N = noise(vec2(p.x.mul(0.9).add(sin(p.y.mul(2.1)).mul(0.12)), p.y.mul(0.11))).a.sub(0.5).max(0).mul(0.13), film: N = smoothstep(0.38, 0.85, noise(p.mul(0.23)).r).mul(0.035);
      const hand: N = exp(positionWorld.y.sub(1.12).div(0.24).pow(2).negate()).mul(smoothstep(0.5, 0.72, noise(p.mul(0.37).add(0.21)).r)).mul(smoothstep(0.35, 0.8, noise(p.mul(0.9)).r)).mul(0.09), dirt: N = arcs.add(film).add(hand).toVar();
      m.opacityNode = m.opacityNode.add(dirt);
      m.colorNode = color = mix(color, vec3(0.62, 0.63, 0.61), dirt.mul(5).clamp(0, 1));
      m.roughnessNode = rough = rough.add(dirt.mul(1.6));
    }
    if (name === 'wireGlass') {
      // Wires thinner than a pixel become a tint instead of dashes.
      const at: N = uv().div(0.0125), px: N = fwidth(at).toVar(), wide = 0.075, d: N = fract(at).sub(0.5).abs().oneMinus().sub(0.5), line: N = px.mul(0.5).add(wide / 2).sub(d).div(px).clamp(0, 1).mul(min(own(wide).div(px), 1)), wire: N = max(line.x, line.y).toVar();
      m.opacityNode = max(m.opacityNode, wire);
      m.colorNode = mix(color, vec3(0.07, 0.075, 0.08), wire);
      m.roughnessNode = mix(rough, 0.45, wire);
    }
  }
  // Fibres scatter the reflection that the standard model would show at flat angles.
  const cloth = s.rough > 0.9 || s.tex?.kind === 'weave';
  return lit(m, s.outdoor ? sky : room, id === 'street' && !s.outdoor ? sky : undefined, name === 'glass' || name === 'tubeGlass' ? 0.8 : s.glass ? 0.4 : soaked ? 0.75 : cloth ? 0.35 : 1, false, mapped);
}

/** Dark glass that something flew through: uneven cracks run out from the hole, others join them, and the hole follows their splinters. The whole part of the uv is the number of the pane. */
function cracked(): { color: N; rough: N; solid: N } {
  const pane: N = uv().floor().toVar(), at: N = fract(uv()), roll = (n: N): N => fract(sin(n.mul(12.9898).add(pane.x.mul(78.233))).mul(43758.5453));
  // In widths of a pane; the panes are about 2.2 times as high as wide.
  const q: N = at.sub(vec2(roll(float(31)).mul(0.4).add(0.3), roll(float(32)).mul(0.4).add(0.3))).mul(vec2(1, 2.2)).toVar(), d: N = length(q).toVar(), n = 13;
  // Every sector between two cracks has its own width and splinters.
  const turn: N = atan(q.y, q.x).div(2 * Math.PI).add(0.5).mul(n).toVar(), k: N = turn.floor().toVar(), side = (i: N): N => i.add(roll(i.add(n).mod(n)).mul(0.62));
  const from: N = k.sub(step(turn, side(k))).toVar(), lo: N = side(from).toVar(), hi: N = side(from.add(1)).toVar(), part: N = turn.sub(lo).div(hi.sub(lo)).toVar();
  const of = (seed: number, i: N): N => roll(i.add(n).mod(n).add(seed)), line = (off: N, wide: number): N => { const w: N = max(fwidth(off), 0.0004); return smoothstep(w.add(wide), 0, off.abs()); };
  const between2 = (seed: number, low: number, span: number): N => mix(of(seed, from), of(seed, from.add(1)), part).mul(span).add(low);
  const arc: N = min(part, part.oneMinus()).mul(hi.sub(lo)).mul(2 * Math.PI / n).mul(d), reach: N = mix(of(50, from), of(50, from.add(1)), step(0.5, part)).mul(0.95).add(0.2);
  const radial: N = line(arc, 0.0012).mul(step(d, reach)), joined: N = max(line(d.sub(between2(70, 0.17, 0.16)), 0.001), line(d.sub(between2(90, 0.36, 0.3)), 0.001).mul(step(0.45, of(110, from)))), crack: N = max(radial, joined).toVar();
  const solid: N = step(between2(130, 0.02, 0.17), d);
  return { solid, color: mix(vec3(0.02, 0.025, 0.028), vec3(0.4, 0.42, 0.43), crack), rough: crack.mul(0.5).add(0.04) };
}

/** The models hold the square root of the colours of plants. */
const tint = (): N => { const c: N = (vertexColor() as N).rgb; return c.mul(c); };

function foliage(sky: Room): THREE.NodeMaterial {
  const m: N = new THREE.MeshLambertNodeMaterial({ map: leafTextures[0], alphaTest: 0.42, side: THREE.DoubleSide }), day = sky === skies.day;
  m.name = 'leaves';
  // The picture is taken under an even sky; a deeper shade between the leaves keeps a spray from looking like one flat leaf.
  const shade: N = pow((materialColor as N).rgb, vec3(day ? 1.8 : 1.2)).mul(day ? 1.3 : 1.65), full: N = shade.mul(tint()).mul(day ? vec3(0.66, 0.74, 0.62) : vec3(1.1, 1.16, 0.95));
  const albedo: N = mix(full, vec3(dot(full, vec3(0.3, 0.6, 0.1))), day ? 0.22 : 0).toVar();
  m.colorNode = vec4(albedo, (materialColor as N).a);
  // Both sides of a card take the normal of the crown, or every second leaf would face away from the light; the picture only ruffles it.
  const ruffle: N = texture(leafTextures[1]).xy.mul(2).sub(1).mul(0.55);
  m.normalNode = normalize((normalViewGeometry as N).add(vec3(ruffle, 0)));
  if (day) {
    haze(m);
    // Seen against the sun, leaves glow: light comes through them, greener and warmer than what they reflect.
    const { dir, color, energy } = OFFICE_SUN, travel = vec3(...new THREE.Vector3(...toWorld(dir)).normalize().toArray()), through: N = dot(normalWorld, travel).mul(0.6).add(0.4).clamp(0, 1);
    const against: N = pow(dot(normalize(cameraPosition.sub(positionWorld)), travel).clamp(0, 1), 5).mul(1.4).add(0.7);
    m.emissiveNode = albedo.mul(vec3(1.2, 1.28, 0.4)).mul(vec3(...color.map((c) => (c * energy * 0.26) / Math.PI) as RGB)).mul(through).mul(against);
  }
  return lit(m, sky, undefined, 1, true);
}

// ------------------------------------------------------------------ sky and probes
const skyCache = new Map<SunSetup, THREE.DataTexture>();
export function skyTexture(sun: SunSetup) {
  let t = skyCache.get(sun);
  if (t) return t;
  const w = 1024, h = 512, data = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const el = ((y + 0.5) / h - 0.5) * Math.PI, ce = Math.cos(el), z = Math.sin(el);
    for (let x = 0; x < w; x++) {
      // Same convention as three.js: u = atan2(dir.z, dir.x) / 2pi + 0.5.
      const a = ((x + 0.5) / w - 0.5) * 2 * Math.PI, c = skyRadiance([Math.cos(a) * ce, -Math.sin(a) * ce, z], sun), i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) data[i + k] = THREE.DataUtils.toHalfFloat(c[k]);
      data[i + 3] = 15360;
    }
  }
  t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.needsUpdate = true;
  skyCache.set(sun, t);
  return t;
}

export interface ProbeSet { textures: THREE.Data3DTexture[]; mean: number }
export async function loadProbes(stage: StageName): Promise<ProbeSet> {
  const all = await unpack(`${stage}.probes.pack`), [x, y, z] = VOLUMES[stage].res, n = x * y * z * 4;
  if (all.length !== n * 3) throw new Error(`Light data of ${stage} does not match the scene`);
  let sum = 0;
  for (let i = 3; i < all.length; i += 4) sum += THREE.DataUtils.fromHalfFloat(all[i]);
  return { textures: [0, 1, 2].map((c) => half(all.slice(c * n, (c + 1) * n), x, y, z)), mean: sum / (all.length / 4) };
}
