import * as THREE from 'three/webgpu';
import { dot, float, length, mix, mrt, normalView, output, pass, pow, renderOutput, screenUV, smoothstep, uniform, vec3, vec4 } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { qa } from '../qa';
import type { Quality } from '../settings';

type N = any;

export interface Preset { /** Samples per pixel of the scene pass: 1 or 4. */ samples: number; scale: number; minScale: number; shadow: number; ao: number; smaa: boolean; bloom: number; mirror: boolean; effects: 0 | 1 | 2; vignette: number }
export const PRESETS: Record<Quality, Preset> = {
  lite: { samples: 4, scale: 0.78, minScale: 0.6, shadow: 2048, ao: 0, smaa: false, bloom: 0, mirror: false, effects: 0, vignette: 0 },
  standard: { samples: 1, scale: 1, minScale: 0.78, shadow: 4096, ao: 0.5, smaa: true, bloom: 0.1, mirror: true, effects: 1, vignette: 0 },
  high: { samples: 1, scale: 1, minScale: 1, shadow: 4096, ao: 1, smaa: true, bloom: 0.14, mirror: true, effects: 2, vignette: 0.16 },
};

for (const p of Object.values(PRESETS)) Object.assign(p, qa.override);

/** Look of a place, applied after tone mapping. */
export interface Grade { exposure: number; contrast: number; saturation: number; tint: [number, number, number] }
export const GRADES: Record<'office' | 'stairs' | 'street', Grade> = {
  office: { exposure: 0.76, contrast: 1.34, saturation: 1.06, tint: [0.992, 1, 1.008] },
  stairs: { exposure: 0.8, contrast: 1.2, saturation: 0.96, tint: [1, 1, 1] },
  street: { exposure: 1.5, contrast: 1.22, saturation: 0.86, tint: [0.985, 1.012, 0.985] },
};

/** Scene, contact shadows, restrained bloom, tone mapping, grading and antialiasing. Nothing blurs the picture. */
export class Post {
  grade = { contrast: uniform(1), saturation: uniform(1), tint: uniform(new THREE.Vector3(1, 1, 1)) };
  /** White flash and fade, 0 to 1. */
  flash = uniform(0);
  #pipeline: N;
  #scene: N;
  #renderer: THREE.WebGPURenderer;
  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera, quality: Quality) {
    // Measured on integrated graphics: multisampling is the cheaper one on WebGPU, the filter on WebGL2.
    const webgl = Boolean((renderer.backend as N).isWebGLBackend), p = quality === 'lite' && webgl ? { ...PRESETS.lite, samples: 1, smaa: true } : PRESETS[quality], scenePass: N = pass(scene, camera, { samples: p.samples > 1 ? p.samples : 0 });
    this.#scene = scenePass;
    this.#renderer = renderer;
    renderer.toneMapping = THREE.AgXToneMapping;
    let color: N;
    if (p.ao) {
      scenePass.setMRT(mrt({ output, normal: normalView }));
      color = scenePass.getTextureNode('output');
      const gtao: N = ao(scenePass.getTextureNode('depth'), scenePass.getTextureNode('normal'), camera);
      gtao.resolutionScale = p.ao;
      gtao.radius.value = 0.35;
      gtao.thickness.value = 0.6;
      // The occlusion is filtered along the surfaces; its noise would show on bright, smooth things.
      const occlusion: N = denoise(gtao.getTextureNode(), scenePass.getTextureNode('depth'), scenePass.getTextureNode('normal'), camera), lit: N = color.rgb.mul(mix(1, occlusion.r, 0.8));
      color = vec4(p.bloom ? lit.add((bloom(color, p.bloom, 0.35, 1.6) as N).rgb) : lit, 1);
    } else color = scenePass.getTextureNode('output');
    const shown: N = (renderOutput(color) as N).rgb, luma: N = dot(shown, vec3(0.2126, 0.7152, 0.0722));
    let out: N = mix(vec3(luma), shown, this.grade.saturation).max(0);
    out = mix(out, smoothstep(0, 1, out), this.grade.contrast.sub(1).mul(2.4)).mul(this.grade.tint);
    if (p.vignette) out = out.mul(float(1).sub(pow(length(screenUV.sub(0.5)).mul(1.414), 2.4).mul(p.vignette)));
    out = mix(out, vec3(0.93, 0.95, 1), this.flash);
    this.#pipeline = new (THREE as N).RenderPipeline(renderer);
    this.#pipeline.outputColorTransform = false;
    this.#pipeline.outputNode = p.smaa ? smaa(vec4(out, 1)) : vec4(out, 1);
  }
  set(renderer: THREE.WebGPURenderer, g: Grade, exposure: number) {
    renderer.toneMappingExposure = g.exposure * exposure;
    this.grade.contrast.value = g.contrast;
    this.grade.saturation.value = g.saturation;
    this.grade.tint.value.set(...g.tint);
  }
  /** Compiles every shader of the visible scene for the pass that draws it, so that the first look around does not stutter. */
  compile(other?: THREE.Scene): Promise<void> {
    const pass = this.#scene, { scene, camera } = pass;
    // Another scene needs its own camera too: the renderer keeps one list of lights for each pair.
    if (other) Object.assign(pass, { scene: other, camera: camera.clone() });
    try { return pass.compileAsync(this.#renderer); }
    finally { Object.assign(pass, { scene, camera }); }
  }
  render() { this.#pipeline.render(); }
  dispose() { this.#pipeline.dispose?.(); }
}
