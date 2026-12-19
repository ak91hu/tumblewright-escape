import * as THREE from 'three';
import { field, N } from '@tumblewright/scene';

function texture(data: Uint8Array, anisotropy: number) {
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

/** Slopes of the fine (rg) and the medium field (ba) of `noiseTexture`, for bumps. */
export function slopeTexture() {
  const data = new Uint8Array(N * N * 4), fine = field(128, 2), medium = field(32, 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, l = y * N + ((x + N - 1) % N), r = y * N + ((x + 1) % N), d = ((y + N - 1) % N) * N + x, u = ((y + 1) % N) * N + x;
    [fine[l] - fine[r], fine[d] - fine[u], medium[l] - medium[r], medium[d] - medium[u]].forEach((v, k) => { data[i + k] = Math.min(255, Math.max(0, 127.5 + v * 127.5)); });
  }
  return texture(data, 8);
}

/** Four tileable fields in one texture: soft, medium, fine and scratched. Shared by every material. */
export function noiseTexture() {
  const data = new Uint8Array(N * N * 4), soft = field(8, 4), medium = field(32, 3), fine = field(128, 2);
  for (let i = 0; i < N * N; i++) {
    const x = i % N, y = Math.floor(i / N);
    data[i * 4] = 255 * soft[i]; data[i * 4 + 1] = 255 * medium[i]; data[i * 4 + 2] = 255 * fine[i];
    data[i * 4 + 3] = 255 * (0.6 * medium[(y * 5 % N) * N + (x >> 5)] + 0.4 * fine[((x * 3) % N) * N + (y >> 4)]);
  }
  return texture(data, 4);
}
