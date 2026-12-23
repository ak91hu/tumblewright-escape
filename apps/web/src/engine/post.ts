import * as THREE from 'three/webgpu';
import { abs, Break, dot, exp, float, floor, Fn, fract, getScreenPosition, getViewPosition, If, interleavedGradientNoise, length, Loop, max, min, mix, mrt, normalize, normalView, output, pass, pow, reflect, renderOutput, rtt, screenCoordinate, screenSize, screenUV, sin, smoothstep, step, texture, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { qa } from '../qa';
import { OFFICE_SUN, type StageName } from '@tumblewright/scene';
import type { Quality } from '../settings';
import { handheld } from '../ui/device';
import { facet, gloss } from './materials';

type N = any;

export interface Preset { /** Samples per pixel of the scene pass: 1 or 4. */ samples: number; scale: number; minScale: number; shadow: number; ao: number; smaa: boolean; bloom: number; mirror: boolean; effects: 0 | 1 | 2; /** Steps through the dusty air. */ shafts: number; vignette: number }
export const PRESETS: Record<Quality, Preset> = {
  lite: { samples: 4, scale: 0.78, minScale: 0.6, shadow: 2048, ao: 0, smaa: false, bloom: 0, mirror: false, effects: 0, shafts: 0, vignette: 0 },
  standard: { samples: 1, scale: 1.2, minScale: 0.78, shadow: 4096, ao: 0.5, smaa: true, bloom: 0.1, mirror: true, effects: 1, shafts: 9, vignette: 0.14 },
  high: { samples: 1, scale: 1.25, minScale: 0.9, shadow: 4096, ao: 1, smaa: true, bloom: 0.14, mirror: true, effects: 2, shafts: 20, vignette: 0.2 },
};

// The pixels of a phone are small and few: there is room to draw more of them.
if (handheld) Object.assign(PRESETS.lite, { scale: 1, minScale: 0.55 });
for (const p of Object.values(PRESETS)) Object.assign(p, qa.override);

/** Look of a place, applied after tone mapping. */
export interface Grade { exposure: number; contrast: number; saturation: number; tint: [number, number, number] }
export const GRADES: Record<StageName, Grade> = {
  office: { exposure: 1.3, contrast: 1.3, saturation: 1.12, tint: [1.006, 1, 0.99] },
  stairs: { exposure: 0.8, contrast: 1.2, saturation: 0.96, tint: [1, 1, 1] },
  sorting: { exposure: 1.16, contrast: 1.24, saturation: 1.1, tint: [1, 1, 0.995] },
  suite: { exposure: 0.9, contrast: 1.28, saturation: 1.08, tint: [1.006, 1, 0.99] },
  dispatch: { exposure: 1.08, contrast: 1.22, saturation: 1.08, tint: [1.02, 1, 0.965] },
  studio: { exposure: 0.96, contrast: 1.3, saturation: 1.24, tint: [1.004, 1, 0.99] },
  canteen: { exposure: 1.32, contrast: 1.2, saturation: 1.14, tint: [1.012, 1, 0.98] },
  street: { exposure: 2.05, contrast: 1.07, saturation: 0.9, tint: [0.985, 1.012, 0.985] },
};

const hash = (p: N): N => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
/** The swimmer's eyes: how the picture looks under water, right at the surface, and through the drops that run off. */
class Eyes {
  /** 1 while any of it can be seen; the pixels skip the work otherwise. */
  #on = uniform(0);
  /** Height of the surface over the eye, in metres. */
  #surface = uniform(-9);
  /** World-up in the directions of the picture, and half its size at 10 cm. */
  #up = uniform(new THREE.Vector3(0, 1, 0));
  #half = uniform(new THREE.Vector2());
  #drops = uniform(0);
  #time = uniform(0);
  #under = false;
  /** Seconds since the head went under: that is when most of the air escapes. */
  #breath = uniform(0);
  /** Positive where the picture is under water. The surface trembles along its line. */
  #depth(): N {
    const at: N = vec3(screenUV.x.sub(0.5).mul(2).mul(this.#half.x), float(0.5).sub(screenUV.y).mul(2).mul(this.#half.y), -0.1);
    return this.#surface.sub(dot(at, this.#up)).add(sin(screenUV.x.mul(9).add(this.#time.mul(3.1))).mul(0.0022)).add(sin(screenUV.x.mul(23).sub(this.#time.mul(5.3))).mul(0.0011));
  }
  /** Where each pixel takes its picture from. */
  bend(): N {
    return Fn(() => {
      const at: N = screenUV.toVar();
      If(this.#on.greaterThan(0.5), () => {
        const s: N = this.#depth().toVar(), under: N = smoothstep(0, 0.002, s), t = this.#time;
        at.addAssign(vec2(sin(screenUV.y.mul(14).add(t.mul(1.9))).add(sin(screenUV.y.mul(31).sub(t.mul(2.7))).mul(0.5)), sin(screenUV.x.mul(17).add(t.mul(2.3)))).mul(0.0055).mul(under));
        // The skin of the water climbs the eye and acts as a lens.
        at.y.addAssign(exp(abs(s).mul(-420)).mul(0.07));
        for (const [cells, speed, seed] of [[9, 0.05, 0], [17, 0.02, 7.3]] as const) {
          const grid: N = vec2(cells * 1.78, cells), p: N = vec2(screenUV.x, screenUV.y.sub(t.mul(speed))).mul(grid).toVar(), cell: N = floor(p).add(seed).toVar(), rnd: N = vec2(hash(cell), hash(cell.add(31.7))).toVar();
          const d: N = fract(p).sub(rnd.mul(0.5).add(0.25)).mul(vec2(1, 0.8)).toVar(), size: N = hash(cell.add(5.1)).sub(0.45).max(0).mul(0.5).mul(smoothstep(0, 0.35, this.#drops)).mul(smoothstep(hash(cell.add(9.4)).mul(0.8), 1, this.#drops.add(0.35)));
          at.addAssign(d.mul(smoothstep(size, size.mul(0.55), length(d))).mul(size.greaterThan(0.01).select(1, 0)).mul(-1.4).div(grid).mul(under.oneMinus()));
        }
        at.assign(at.clamp(0.001, 0.999));
      });
      return at;
    })();
  }
  /** Silt swallows the light within an arm's length; bubbles rise past the eye. */
  colour(picture: N): N {
    return Fn(() => {
      const c: N = picture.toVar();
      If(this.#on.greaterThan(0.5), () => {
        const s: N = this.#depth().toVar(), under: N = smoothstep(0, 0.0016, s).toVar(), t = this.#time, high: N = float(0.5).sub(screenUV.y).add(this.#up.z.mul(-0.5)).toVar(), deep: N = smoothstep(0, 0.7, this.#surface);
        const beam: N = sin(screenUV.x.mul(7).add(high.mul(2.2)).add(t.mul(0.35))).mul(sin(screenUV.x.mul(17).sub(high.mul(3)).sub(t.mul(0.5)))).max(0).mul(smoothstep(-0.35, 0.6, high));
        const murk: N = vec3(0.05, 0.064, 0.036).mul(smoothstep(-0.7, 0.8, high).mul(1.9).add(0.3)).add(vec3(0.09, 0.105, 0.06).mul(beam)).mul(deep.mul(-0.35).add(1));
        const w: N = mix(c.mul(vec3(0.8, 0.9, 0.6)), murk, deep.mul(0.22).add(0.56)).toVar();
        for (const [cells, speed, seed] of [[7, 0.5, 3.1], [13, 0.38, 11.9], [24, 0.3, 23.7]] as const) {
          const column: N = floor(screenUV.x.mul(cells * 1.78)), p: N = vec2(screenUV.x.mul(cells * 1.78).add(sin(t.mul(3).add(column)).mul(0.12)), screenUV.y.mul(cells).add(t.mul(speed * cells)).add(hash(vec2(column, seed)).mul(9))).toVar(), cell: N = floor(p).toVar(), swarm: N = sin(screenUV.x.mul(8.3).add(seed).add(sin(t.mul(0.7)).mul(0.6))).mul(0.5).add(0.5), size: N = hash(cell.add(seed)).sub(swarm.mul(-0.3).add(0.98).sub(exp(this.#breath.mul(-1.1)).mul(0.22))).max(0).mul(1.1).min(0.34).toVar();
          const q: N = fract(p).sub(0.5).sub(vec2(sin(cell.x.mul(7).add(cell.y.mul(3))).mul(0.14), 0)).mul(vec2(1, 1.25)), d: N = length(q), rim: N = smoothstep(size.mul(0.72), size.mul(0.97), d).mul(smoothstep(size.add(0.02), size, d)), shine: N = smoothstep(size.mul(0.4), 0, length(q.add(size.mul(0.4))));
          w.addAssign(rim.mul(0.11).add(shine.mul(0.24)).mul(size.greaterThan(0.015).select(1, 0)).mul(vec3(0.85, 1, 0.8)));
        }
        c.assign(mix(c, w, under));
        c.mulAssign(exp(abs(s.sub(0.0012)).mul(-900)).mul(-0.55).add(1));
        c.addAssign(exp(abs(s.add(0.0016)).mul(-1100)).mul(0.1));
      });
      return c;
    })();
  }
  /** `surface` is the height of the water at the eye; undefined on dry land. Returns whether the head is under water. */
  set(camera: THREE.PerspectiveCamera, surface: number | undefined, dt: number): boolean {
    const over = surface === undefined ? -9 : surface - camera.position.y, under = over > 0, e = camera.matrixWorld.elements, half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.1;
    this.#time.value += dt;
    this.#surface.value = over;
    this.#up.value.set(e[1], e[5], e[9]);
    this.#half.value.set(half * camera.aspect, half);
    this.#drops.value = under ? 0 : this.#under ? 1 : Math.max(0, this.#drops.value - dt / 3.2);
    this.#breath.value = under ? (this.#under ? this.#breath.value + dt : 0) : 9;
    this.#under = under;
    this.#on.value = over > -0.12 || this.#drops.value > 0 ? 1 : 0;
    return under;
  }
}

/** What a wet floor or a dark screen mirrors is taken from the picture itself; where the ray finds nothing, the baked reflection stays. */
function mirrored(color: N, depth: N, normals: N, camera: THREE.Camera): N {
  const proj: N = uniform(camera.projectionMatrix), inverse: N = uniform(camera.projectionMatrixInverse), place = (at: N): N => getViewPosition(at, depth.sample(at).r, inverse);
  return Fn(([base]: N[]) => {
    const out: N = base.toVar(), at: N = screenUV, n: N = normals.sample(at).rgb.toVar(), share: N = length(n).sub(1).clamp(0, 1).toVar();
    If(share.greaterThan(0.1), () => {
      const p: N = place(at).toVar(), view: N = normalize(p).toVar(), normal: N = normalize(n).toVar(), ray: N = reflect(view, normal).toVar(), shift: N = interleavedGradientNoise(screenCoordinate).mul(0.2).add(0.4).toVar();
      const before: N = float(0).toVar(), found: N = float(0).toVar(), s: N = vec2(0).toVar();
      const gap = (t: N): N => { const q: N = p.add(ray.mul(t)).toVar(); s.assign(getScreenPosition(q, proj)); return place(s).z.sub(q.z); };
      Loop(32, ({ i }: N) => {
        const k: N = float(i).add(shift).add(0.4).div(32).toVar(), t: N = k.mul(k).mul(22).toVar(), g: N = gap(t).toVar();
        If(min(min(s.x, s.y), min(s.x.oneMinus(), s.y.oneMinus())).lessThan(0).or(p.z.add(ray.z.mul(t)).greaterThan(-0.05)), () => { Break(); });
        If(g.greaterThan(0.004).and(g.lessThan(t.mul(0.3).add(0.15))), () => {
          const lo: N = before.toVar(), hi: N = t.toVar();
          for (let r = 0; r < 6; r++) { const half: N = lo.add(hi).mul(0.5).toVar(), inside: N = step(0, gap(half)).toVar(); hi.assign(mix(hi, half, inside)); lo.assign(mix(half, lo, inside)); }
          // On a real surface the gap closes; behind the edge of something nearer it stays open, and the ray goes on.
          const over: N = gap(hi).toVar(), under: N = gap(lo).toVar();
          const loose: N = over.div(t.mul(0.05).add(0.05)).toVar();
          If(loose.lessThan(1), () => {
            // The crossing itself, between the last two steps: edges in the mirror stay straight.
            gap(mix(lo, hi, under.negate().div(over.sub(under).max(1e-4)).clamp(0, 1)));
            // A hit that only just counts, at the rim of something, fades out; full or nothing would leave a row of teeth.
            found.assign(smoothstep(1, 0.4, loose));
            Break();
          });
        });
        before.assign(t);
      });
      const edge: N = min(min(s.x, s.y), min(s.x.oneMinus(), s.y.oneMinus())), fresnel: N = pow(dot(view, normal).negate().clamp(0, 1).oneMinus(), 5).mul(0.96).add(0.04);
      // Four taps hide the rows of the depth picture, which show as steps along slanted edges.
      const px: N = vec2(1.6).div(screenSize), tap = (x: number, y: number): N => min(color.sample(s.add(px.mul(vec2(x, y))).clamp(0.001, 0.999)).rgb, 12), seen: N = tap(-1, -0.4).add(tap(0.4, -1)).add(tap(1, 0.4)).add(tap(-0.4, 1)).mul(0.25).mul(fresnel);
      const k: N = found.mul(smoothstep(0, 0.07, edge)).mul(share).toVar();
      out.assign(base.mul(k.mul(share).mul(0.75).oneMinus()).add(seen.mul(k)));
    });
    return out;
  });
}

/** Sunlight in the dusty air of the rooms: a short walk along each ray through the map of the sun, at half the resolution. */
class Shafts {
  strength = uniform(0);
  color: N;
  #sun: THREE.DirectionalLight;
  #map: N;
  constructor(depth: N, camera: THREE.Camera, sun: THREE.DirectionalLight, steps: number) {
    this.#sun = sun;
    const empty = new THREE.DepthTexture(1, 1);
    empty.compareFunction = THREE.LessEqualCompare;
    this.#map = texture(empty);
    const inverse: N = uniform(camera.projectionMatrixInverse), world: N = uniform(camera.matrixWorld), chart: N = uniform(sun.shadow.matrix);
    const air: N = Fn(() => {
      const eye: N = world.mul(vec4(0, 0, 0, 1)).xyz.toVar(), way: N = world.mul(vec4(getViewPosition(uv(), depth.sample(uv()).r, inverse), 1)).xyz.sub(eye).toVar(), far: N = min(length(way), 18).toVar(), dir: N = normalize(way).toVar(), stride: N = far.div(steps).toVar(), shift: N = interleavedGradientNoise(screenCoordinate).toVar(), sum: N = float(0).toVar();
      Loop(steps, ({ i }: N) => {
        const p: N = eye.add(dir.mul(float(i).add(shift).mul(stride))).toVar(), c: N = chart.mul(vec4(p, 1)).xyz.toVar();
        // Only the air of the rooms holds dust: not that beyond the windows.
        sum.addAssign(this.#map.sample(vec2(c.x, c.y.oneMinus())).compare(c.z).r.mul(step(p.x, 7.2)).mul(step(c.x.sub(0.5).abs().max(c.y.sub(0.5).abs()), 0.5)));
      });
      // Dust throws most of the light onwards: the shafts show best against the sun.
      const facing: N = dot(dir, this.#towards).toVar();
      return vec4(vec3(sum.mul(stride).mul(pow(float(1.36).sub(facing.mul(1.2)), -1.5).mul(0.64).add(0.12)).mul(this.strength)), 1);
    })();
    const half: N = (rtt as N)(air, null, null, { type: THREE.HalfFloatType }).setResolutionScale(steps > 12 ? 0.5 : 0.34), px: N = vec2(steps > 12 ? 2 : 3).div(screenSize);
    let soft: N = vec3(0);
    for (const x of [-2, 0, 2]) for (const y of [-2, 0, 2]) soft = soft.add(half.sample(screenUV.add(px.mul(vec2(x, y)))).rgb);
    this.color = soft.div(9).mul(vec3(...OFFICE_SUN.color));
  }
  #towards = uniform(new THREE.Vector3(0, 1, 0));
  update() {
    const map = this.#sun.shadow.map?.depthTexture;
    if (map && this.#map.value !== map) this.#map.value = map;
    this.#towards.value.copy(this.#sun.position).sub(this.#sun.target.position).normalize();
  }
}

/** Scene, contact shadows, restrained bloom, tone mapping, grading and antialiasing. Nothing blurs the picture. */
export class Post {
  grade = { contrast: uniform(1), saturation: uniform(1), tint: uniform(new THREE.Vector3(1, 1, 1)) };
  /** White flash and fade, 0 to 1. */
  flash = uniform(0);
  eyes = new Eyes();
  #pipeline: N;
  #scene: N;
  #renderer: THREE.WebGPURenderer;
  #shafts?: Shafts;
  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera, quality: Quality, sun: THREE.DirectionalLight) {
    // Measured on integrated graphics: multisampling is the cheaper one on WebGPU, the filter on WebGL2.
    const webgl = Boolean((renderer.backend as N).isWebGLBackend), p = quality === 'lite' && webgl ? { ...PRESETS.lite, samples: 1, smaa: true } : PRESETS[quality], scenePass: N = pass(scene, camera, { samples: p.samples > 1 ? p.samples : 0 });
    this.#scene = scenePass;
    this.#renderer = renderer;
    renderer.toneMapping = THREE.AgXToneMapping;
    const bend: N = this.eyes.bend();
    let color: N;
    if (p.ao) {
      // The length of a normal says how much of a mirror the pixel is. Rain, mist and glass only shorten what lies behind them: a drop leaves no hole in a puddle.
      const mirrors: N = step(0.05, gloss);
      scenePass.setMRT(mrt({ output, normal: vec4(mix(normalView, facet, mirrors).mul(gloss.add(1)).mul(max(step(0.999, output.a), mirrors)), output.a) }).setBlendMode('normal', new THREE.BlendMode(THREE.MaterialBlending)));
      color = scenePass.getTextureNode('output');
      const gtao: N = ao(scenePass.getTextureNode('depth'), scenePass.getTextureNode('normal'), camera);
      gtao.resolutionScale = p.ao;
      gtao.radius.value = 0.45;
      gtao.thickness.value = 0.6;
      // The occlusion is filtered along the surfaces; its noise would show on bright, smooth things.
      const occlusion: N = denoise(gtao.getTextureNode(), scenePass.getTextureNode('depth'), scenePass.getTextureNode('normal'), camera), plain: N = color.sample(bend).rgb.mul(mix(1, occlusion.r, 0.92));
      let lit: N = plain;
      const depth: N = scenePass.getTextureNode('depth');
      if (p.effects === 2) lit = mirrored(color, depth, scenePass.getTextureNode('normal'), camera)(plain);
      if (p.shafts) { this.#shafts = new Shafts(depth, camera, sun, p.shafts); lit = lit.add(this.#shafts.color); }
      // Light that goes through a film and comes back from behind it is red: a warm ring around everything bright.
      color = vec4(p.bloom ? lit.add((bloom(min(color as N, 3) as N, p.bloom, 0.35, 1.6) as N).rgb.mul(vec3(1.22, 0.98, 0.86))) : lit, 1);
    } else color = scenePass.getTextureNode('output').sample(bend);
    const shown: N = (renderOutput(color) as N).rgb, luma: N = dot(shown, vec3(0.2126, 0.7152, 0.0722));
    let out: N = mix(vec3(luma), shown, this.grade.saturation).max(0);
    out = mix(out, smoothstep(0, 1, out), this.grade.contrast.sub(1).mul(2.4)).mul(this.grade.tint);
    // Shadows lean towards the blue of the sky, lights towards the sun, as a colourist would have it.
    if (p.effects) out = out.add(vec3(-0.012, 0.001, 0.016).mul(luma.oneMinus().pow(2)).mul(smoothstep(0, 0.12, luma))).add(vec3(0.02, 0.006, -0.022).mul(smoothstep(0.35, 1, luma)));
    if (p.vignette) out = out.mul(float(1).sub(pow(length(screenUV.sub(0.5)).mul(1.414), 2.4).mul(p.vignette)));
    out = mix(this.eyes.colour(out), vec3(0.93, 0.95, 1), this.flash);
    this.#pipeline = new (THREE as N).RenderPipeline(renderer);
    this.#pipeline.outputColorTransform = false;
    const picture: N = p.smaa ? smaa(vec4(out, 1)) : vec4(out, 1);
    // Two hashes make triangular noise of one 8-bit step: dark skies and walls stay free of bands. High adds the grain of a sensor.
    const at: N = screenUV.add(fract(time.mul(0.37)).mul(p.effects === 2 ? 1 : 0)).mul(913), speck: N = hash(at).add(hash(at.add(17.7))).sub(1);
    this.#pipeline.outputNode = p.effects ? vec4(picture.rgb.add(speck.mul(p.effects === 2 ? 0.011 : 0.0055)), 1) : picture;
  }
  #seen?: Grade;
  /** The eye needs a moment to get used to another room; without `dt` the look changes at once. `air` is the share of dust that shows the sunlight. */
  set(renderer: THREE.WebGPURenderer, g: Grade, exposure: number, dt = 9, air = 0) {
    const k = this.#seen && !qa.on ? 1 - Math.exp(-dt * 2.4) : 1, s = (this.#seen ??= { ...g, tint: [...g.tint] });
    s.exposure += (g.exposure * exposure - s.exposure) * k;
    s.contrast += (g.contrast - s.contrast) * k;
    s.saturation += (g.saturation - s.saturation) * k;
    g.tint.forEach((v, i) => { s.tint[i] += (v - s.tint[i]) * k; });
    renderer.toneMappingExposure = s.exposure;
    this.grade.contrast.value = s.contrast;
    this.grade.saturation.value = s.saturation;
    this.grade.tint.value.set(...s.tint);
    if (this.#shafts) this.#shafts.strength.value = air;
  }
  /** Compiles every shader of the visible scene for the pass that draws it, so that the first look around does not stutter. */
  compile(other?: THREE.Scene): Promise<void> {
    const pass = this.#scene, { scene, camera } = pass;
    // Another scene needs its own camera too: the renderer keeps one list of lights for each pair.
    if (other) Object.assign(pass, { scene: other, camera: camera.clone() });
    try { return pass.compileAsync(this.#renderer); }
    finally { Object.assign(pass, { scene, camera }); }
  }
  render() { this.#shafts?.update(); this.#pipeline.render(); }
  dispose() { this.#pipeline.dispose?.(); }
}
