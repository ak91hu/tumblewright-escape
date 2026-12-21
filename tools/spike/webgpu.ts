import * as THREE from 'three/webgpu';
import { float, mrt, mx_noise_float, normalView, output, pass, positionWorld, renderOutput } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { content } from './scene.ts';
export async function start(which: string) {
  const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance', forceWebGL: which === 'webgpu-gl' });
  await renderer.init();
  renderer.setPixelRatio(1); renderer.setSize(1920, 1080); renderer.shadowMap.enabled = true; renderer.info.autoReset = false; renderer.toneMapping = THREE.AgXToneMapping; document.body.append(renderer.domElement);
  const { scene, camera } = content(THREE, (p, lightMap) => {
    const m = new THREE.MeshStandardNodeMaterial({ ...p, lightMap });
    // `&detail=1` adds the shared TSL detail layer; the default run has the same shading as the classic renderer.
    if (lightMap && location.search.includes('detail=1')) m.roughnessNode = float(p.roughness).add(mx_noise_float(positionWorld.mul(6)).mul(0.08));
    return m;
  });
  const post = new (THREE as any).RenderPipeline(renderer), scenePass: any = pass(scene, camera);
  scenePass.setMRT(mrt({ output, normal: normalView }));
  const color = scenePass.getTextureNode('output'), depth = scenePass.getTextureNode('depth'), gtao: any = ao(depth, scenePass.getTextureNode('normal'), camera);
  gtao.resolutionScale = 0.5;
  const lit: any = color.mul(gtao.getTextureNode().r);
  post.outputColorTransform = false;
  post.outputNode = smaa(renderOutput(lit.add(bloom(color, 0.2, 0.4, 1.5))));
  await renderer.compileAsync(scene, camera); post.render();
  const backend: any = renderer.backend, gl = backend.gl as WebGL2RenderingContext | undefined, px = new Uint8Array(4);
  let calls = 0, triangles = 0;
  return {
    async frame(i: number) { camera.position.x = 0.25 + Math.sin(i / 20) * 0.1; renderer.info.reset(); post.render(); calls = (renderer.info.render as any).drawCalls; triangles = renderer.info.render.triangles; },
    async gpuDone() { if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); else await backend.device.queue.onSubmittedWorkDone(); },
    info: () => ({ backend: gl ? 'webgl2 (node renderer)' : 'webgpu', calls, triangles }),
  };
}
