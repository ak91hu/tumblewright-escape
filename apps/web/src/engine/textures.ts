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

/** Atlas of four twigs with leaves; the colour comes from the vertices. */
export function leafTexture(anisotropy: number) {
  const S = 1024, canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const c = canvas.getContext('2d')!;
  let seed = 5;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let q = 0; q < 4; q++) for (let k = 0; k < 90; k++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * S * 0.185;
    c.save();
    c.translate((q % 2) * S / 2 + S / 4 + Math.cos(a) * d, Math.floor(q / 2) * S / 2 + S / 4 + Math.sin(a) * d);
    c.rotate(r() * 6.28);
    c.scale(0.65 + r() * 0.6, 1);
    const l = S * (0.021 + r() * 0.013), w = l * 0.36, v = 175 + r() * 80;
    const g = c.createLinearGradient(-w, 0, w, 0);
    g.addColorStop(0, `rgb(${v * 0.82},${v * 0.82},${v * 0.82})`); g.addColorStop(0.5, `rgb(${v},${v},${v})`); g.addColorStop(1, `rgb(${v * 0.9},${v * 0.9},${v * 0.9})`);
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, -l); c.bezierCurveTo(w * 1.5, -l * 0.35, w, l * 0.6, 0, l); c.bezierCurveTo(-w, l * 0.6, -w * 1.5, -l * 0.35, 0, -l);
    c.fill();
    c.strokeStyle = 'rgba(120,120,120,.5)'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(0, -l * 0.9); c.lineTo(0, l); c.stroke();
    c.restore();
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}
