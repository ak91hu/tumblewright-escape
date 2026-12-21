import * as THREE from 'three';
import { BloomEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { content } from './scene.ts';
export async function start() {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setSize(1920, 1080); renderer.setPixelRatio(1); renderer.shadowMap.enabled = true; renderer.info.autoReset = false; document.body.append(renderer.domElement);
  const { scene, camera } = content(THREE, (p, lightMap) => new THREE.MeshStandardMaterial({ ...p, lightMap }));
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const ao = new N8AOPostPass(scene, camera, 1920, 1080); ao.configuration.halfRes = true; ao.configuration.gammaCorrection = false; ao.setQualityMode('Performance'); composer.addPass(ao);
  composer.addPass(new EffectPass(camera, new BloomEffect({ mipmapBlur: true, intensity: 0.2, luminanceThreshold: 1.5 }), new ToneMappingEffect({ mode: ToneMappingMode.AGX }), new SMAAEffect()));
  await renderer.compileAsync(scene, camera); composer.render();
  const gl = renderer.getContext() as WebGL2RenderingContext, px = new Uint8Array(4);
  let calls = 0, triangles = 0;
  return {
    async frame(i: number) { camera.position.x = 0.25 + Math.sin(i / 20) * 0.1; renderer.info.reset(); composer.render(); calls = renderer.info.render.calls; triangles = renderer.info.render.triangles; },
    async gpuDone() { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); },
    info: () => ({ backend: 'webgl2', calls, triangles }),
  };
}
