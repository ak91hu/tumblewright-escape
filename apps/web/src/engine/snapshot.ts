import * as THREE from 'three/webgpu';
import { buildingKey } from '@tumblewright/scene';
import { part } from './parts';

/** Picture of the building key for the case file, taken from the real model with a small light rig of its own. */
export async function snapshot(renderer: THREE.WebGPURenderer): Promise<string> {
  const w = 256, h = 164, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, w / h, 0.01, 2), object = part(buildingKey), target = new THREE.RenderTarget(w, h, { samples: 4 });
  object.rotation.set(Math.PI / 2.4, 0.35, 0.9);
  scene.add(object, new THREE.AmbientLight(0xffffff, 0.8));
  const key = new THREE.DirectionalLight(0xfff0d8, 5);
  key.position.set(0.5, 1, 1.2);
  scene.add(key);
  scene.background = new THREE.Color(0x10151b);
  camera.position.set(0, 0, 0.36);
  camera.lookAt(0, 0.004, 0);
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(before);
  const raw = (await renderer.readRenderTargetPixelsAsync(target, 0, 0, w, h)) as Uint8Array;
  target.dispose();
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, image = c.createImageData(w, h), stride = raw.length / h, srgb = (v: number) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  canvas.width = w;
  canvas.height = h;
  const flip = (renderer.backend as unknown as { isWebGLBackend?: boolean }).isWebGLBackend;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (flip ? h - 1 - y : y) * stride + x * 4, o = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) image.data[o + k] = srgb(raw[i + k] / 255);
    image.data[o + 3] = 255;
  }
  c.putImageData(image, 0, 0);
  return canvas.toDataURL('image/webp', 0.9);
}
