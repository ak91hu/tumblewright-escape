import * as THREE from 'three';
import type { Surface } from '@tumblewright/scene';

const N = 512;
const fract = (x: number) => x - Math.floor(x);
const hash = (x: number, y: number, s: number) => fract(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);

/** Tileable value noise field with `cells` lattice cells per tile. */
const fields = new Map<string, Float32Array>();
function field(cells: number, octaves: number): Float32Array {
  const id = `${cells}.${octaves}`;
  let f = fields.get(id);
  if (f) return f;
  f = new Float32Array(N * N);
  let amp = 0.5, total = 0;
  for (let o = 0, c = cells; o < octaves && c <= N; o++, c *= 2, amp *= 0.55) {
    const lattice = Float32Array.from({ length: c * c }, (_, i) => hash(i % c, Math.floor(i / c), o));
    total += amp;
    for (let y = 0; y < N; y++) {
      const v = (y / N) * c, iy = Math.floor(v), fy = v - iy, ty = fy * fy * (3 - 2 * fy), r0 = iy * c, r1 = ((iy + 1) % c) * c;
      for (let x = 0; x < N; x++) {
        const u = (x / N) * c, ix = Math.floor(u), fx = u - ix, tx = fx * fx * (3 - 2 * fx), jx = (ix + 1) % c;
        const a = lattice[r0 + ix] + (lattice[r0 + jx] - lattice[r0 + ix]) * tx, b = lattice[r1 + ix] + (lattice[r1 + jx] - lattice[r1 + ix]) * tx;
        f[y * N + x] += amp * (a + (b - a) * ty);
      }
    }
  }
  for (let i = 0; i < f.length; i++) f[i] = Math.min(1, Math.max(0, (f[i] / total - 0.5) * 1.9 + 0.5));
  fields.set(id, f);
  return f;
}

const srgb = (v: number) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function texture(data: Uint8Array, metres: number, color: boolean, anisotropy: number) {
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.repeat.set(1 / metres, 1 / metres);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Colour, normal and roughness textures of a surface. UVs are in metres. */
export function surfaceTextures(s: Surface, anisotropy: number) {
  const { kind, m, cells = 64, bump = 0.2, seam, n = 1 } = s.tex!;
  const c1 = s.c, c2 = s.c2 ?? s.c;
  const grainField = field(64, 2);
  const fine = field(Math.min(256, Math.max(8, Math.round(cells / 2))), 3), large = field(8, 4);
  const mix = new Float32Array(N * N), height = new Float32Array(N * N), joint = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    if (kind === 'wood') {
      // Long grain along the texture's x axis, slightly wavy.
      const v = y / N + (large[i] - 0.5) * 0.05, grain = grainField[(Math.floor(v * N * 2 + N * 2) % N) * N + (x >> 4)];
      const rings = 0.5 + 0.5 * Math.sin((v * 16 + large[((y >> 2) % N) * N + (x >> 4)] * 1.6) * Math.PI * 2);
      mix[i] = 0.35 * rings + 0.65 * grain;
      height[i] = grain * 0.6 + rings * 0.15;
    } else if (kind === 'brushed') {
      // Fine scratches along x.
      const line = grainField[y * N + (x >> 6)], cross = fine[(y * 7 % N) * N + (x >> 3)];
      mix[i] = 0.7 * line + 0.3 * cross;
      height[i] = line;
    } else if (kind === 'weave') {
      const u = (x / N) * n, v = (y / N) * n, over = (Math.floor(u) + Math.floor(v)) % 2;
      const thread = over ? Math.sin(fract(u) * Math.PI) : Math.sin(fract(v) * Math.PI);
      mix[i] = 0.6 * thread + 0.4 * fine[i];
      height[i] = thread;
    } else if (kind === 'tiles' || kind === 'keys') {
      const u = fract((x / N) * n), v = fract((y / N) * n), edge = Math.min(u, v, 1 - u, 1 - v) * (m / n);
      const gap = kind === 'keys' ? 0.0016 : 0.0022;
      joint[i] = 1 - THREE.MathUtils.smoothstep(edge, gap * 0.5, gap * 1.5 + m / N);
      const tone = kind === 'tiles' ? hash(Math.floor((x / N) * n), Math.floor((y / N) * n), 3) * 0.35 : 0;
      mix[i] = 0.6 * fine[i] + 0.2 * large[i] + tone;
      height[i] = (1 - joint[i]) * (kind === 'keys' ? 1 : 0.8) + fine[i] * (kind === 'keys' ? 0.02 : 0.35);
    } else {
      mix[i] = 0.65 * fine[i] + 0.35 * large[i];
      height[i] = fine[i];
    }
  }
  const color = new Uint8Array(N * N * 4), normal = new Uint8Array(N * N * 4), rough = new Uint8Array(N * N * 4);
  const strength = bump * 2.2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, j = i * 4, t = mix[i], g = joint[i];
    for (let c = 0; c < 3; c++) {
      const v = c1[c] + (c2[c] - c1[c]) * t;
      color[j + c] = srgb(seam ? v + (seam[c] - v) * g : v);
    }
    const dx = (height[y * N + ((x + 1) % N)] - height[y * N + ((x + N - 1) % N)]) * strength;
    const dy = (height[((y + 1) % N) * N + x] - height[((y + N - 1) % N) * N + x]) * strength;
    const l = 1 / Math.hypot(dx, dy, 1);
    normal[j] = 127.5 * (1 - dx * l); normal[j + 1] = 127.5 * (1 - dy * l); normal[j + 2] = 127.5 * (1 + l);
    rough[j + 1] = 255 * Math.min(1, s.rough * (0.88 + 0.24 * large[i]) + g * 0.1);
    color[j + 3] = normal[j + 3] = rough[j + 3] = 255;
  }
  return { map: texture(color, m, true, anisotropy), normalMap: texture(normal, m, false, anisotropy), roughnessMap: texture(rough, m, false, anisotropy) };
}

/** Slopes of the fine (rg) and the medium field (ba) of `noiseTexture`, for bumps. */
export function slopeTexture() {
  const data = new Uint8Array(N * N * 4), fine = field(128, 2), medium = field(32, 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, l = y * N + ((x + N - 1) % N), r = y * N + ((x + 1) % N), d = ((y + N - 1) % N) * N + x, u = ((y + 1) % N) * N + x;
    [fine[l] - fine[r], fine[d] - fine[u], medium[l] - medium[r], medium[d] - medium[u]].forEach((v, k) => { data[i + k] = Math.min(255, Math.max(0, 127.5 + v * 127.5)); });
  }
  const t = texture(data, 1, false, 8);
  t.repeat.set(1, 1);
  return t;
}

/** Four tileable fields in one texture: soft, medium, fine and scratched. Shared by every material. */
export function noiseTexture() {
  const data = new Uint8Array(N * N * 4), soft = field(8, 4), medium = field(32, 3), fine = field(128, 2);
  for (let i = 0; i < N * N; i++) {
    const x = i % N, y = Math.floor(i / N);
    data[i * 4] = 255 * soft[i]; data[i * 4 + 1] = 255 * medium[i]; data[i * 4 + 2] = 255 * fine[i];
    data[i * 4 + 3] = 255 * (0.6 * medium[(y * 5 % N) * N + (x >> 5)] + 0.4 * fine[((x * 3) % N) * N + (y >> 4)]);
  }
  const t = texture(data, 1, false, 4);
  t.repeat.set(1, 1);
  return t;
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
