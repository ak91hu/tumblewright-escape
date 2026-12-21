import type { RGB, Surface } from './palette.ts';

/** Edge of every generated picture. */
export const N = 512;
const fract = (x: number) => x - Math.floor(x);
const hash = (x: number, y: number, s: number) => fract(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);

/** Tileable value noise field with `cells` lattice cells per tile. */
const fields = new Map<string, Float32Array>();
export function field(cells: number, octaves: number): Float32Array {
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

const smoothstep = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Darkest and brightest value of the pictures of a surface: colour, occlusion, roughness. The pictures hold the place
 * between the two. Pale patterns would otherwise differ by less than one step of the compressed format.
 */
export function surfaceRange(s: Surface) {
  const { bump = 0.2, seam } = s.tex!, colors = [s.c, s.c2 ?? s.c, ...(seam ? [seam] : [])], pick = (f: typeof Math.min) => [0, 1, 2].map((k) => f(...colors.map((c) => c[k]))) as RGB;
  return { color: [pick(Math.min), pick(Math.max)], occlusion: [1 - (seam ? 0.55 : 0) - 0.3 * bump, 1], rough: [0.88 * s.rough, Math.min(1, 1.12 * s.rough + (seam ? 0.1 : 0))] } as const;
}

/** Colour, normal and occlusion/roughness pictures of a patterned surface; one tile of `s.tex.m` metres. Row 0 is v = 0. */
export function surfacePixels(s: Surface) {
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
    } else if (kind === 'planks') {
      // Boards along x, two per row and tile; every one has its own tone and grain.
      const v = (y / N) * n, row = Math.floor(v), u = (x / N) * 2 + hash(row, 3, 7) * 2, board = (Math.floor(u) % 2) + row * 2;
      const edge = Math.min(Math.min(fract(v), 1 - fract(v)) * (m / n), Math.min(fract(u), 1 - fract(u)) * (m / 2)), shift = Math.floor(hash(board, 1, 2) * N);
      joint[i] = 1 - smoothstep(edge, 0.0006, 0.0016 + m / N);
      const grain = grainField[((y * 2 + shift) % N) * N + (((x + shift) % N) >> 4)], rings = 0.5 + 0.5 * Math.sin((fract(v) * 5 + large[((y + shift) % N) * N + (((x >> 2) + shift) % N)] * 3.2) * Math.PI * 2);
      mix[i] = 0.42 * hash(board, 5, 1) + 0.36 * grain + 0.22 * rings;
      height[i] = (1 - joint[i]) * 0.9 + grain * 0.35;
    } else if (kind === 'tiles' || kind === 'keys') {
      const u = fract((x / N) * n), v = fract((y / N) * n), edge = Math.min(u, v, 1 - u, 1 - v) * (m / n);
      const gap = kind === 'keys' ? 0.0016 : 0.0022;
      joint[i] = 1 - smoothstep(edge, gap * 0.5, gap * 1.5 + m / N);
      const tone = kind === 'tiles' ? hash(Math.floor((x / N) * n), Math.floor((y / N) * n), 3) * 0.35 : 0;
      mix[i] = 0.6 * fine[i] + 0.2 * large[i] + tone;
      height[i] = (1 - joint[i]) * (kind === 'keys' ? 1 : 0.8) + fine[i] * (kind === 'keys' ? 0.02 : 0.35);
    } else {
      mix[i] = 0.65 * fine[i] + 0.35 * large[i];
      height[i] = fine[i];
    }
  }
  const color = new Uint8Array(N * N * 4), normal = new Uint8Array(N * N * 4), orm = new Uint8Array(N * N * 4);
  const strength = bump * 2.2, range = surfaceRange(s), place = (v: number, [lo, hi]: readonly [number, number] | readonly number[]) => (hi > lo ? 255 * Math.min(1, Math.max(0, (v - lo) / (hi - lo))) : 0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, j = i * 4, t = mix[i], g = joint[i];
    for (let c = 0; c < 3; c++) {
      const v = c1[c] + (c2[c] - c1[c]) * t;
      color[j + c] = place(seam ? v + (seam[c] - v) * g : v, [range.color[0][c], range.color[1][c]]);
    }
    const dx = (height[y * N + ((x + 1) % N)] - height[y * N + ((x + N - 1) % N)]) * strength;
    const dy = (height[((y + 1) % N) * N + x] - height[((y + N - 1) % N) * N + x]) * strength;
    const l = 1 / Math.hypot(dx, dy, 1);
    normal[j] = 127.5 * (1 - dx * l); normal[j + 1] = 127.5 * (1 - dy * l); normal[j + 2] = 127.5 * (1 + l);
    // Light hardly reaches the joints and the valleys between threads and scratches.
    orm[j] = place(1 - 0.55 * g - 0.3 * bump * (1 - height[i]), range.occlusion);
    orm[j + 1] = place(s.rough * (0.88 + 0.24 * large[i]) + g * 0.1, range.rough);
    color[j + 3] = normal[j + 3] = orm[j + 3] = 255;
  }
  return { color, normal, orm };
}

/** Layout of the texture that moves the flood through the fire door: frames side by side, each a grid over the floor in metres. */
export const BURST = { columns: 10, rows: 9, points: [100, 80], size: [15, 12], seconds: 5, /** Range of the depths. */ height: [0, 0.75], /** Steepest slope. */ slope: 2 } as const;
