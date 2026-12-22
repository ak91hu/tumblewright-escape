import type { RGB, Surface } from './palette.ts';

/** Edge of every generated picture. */
export const N = 512;
const fract = (x: number) => x - Math.floor(x);
const hash = (x: number, y: number, s: number) => fract(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);

/** Tileable value noise field with `cells` lattice cells per tile. */
const fields = new Map<string, Float32Array>();
export function field(cells: number, octaves: number, size = N): Float32Array {
  const id = `${cells}.${octaves}.${size}`;
  let f = fields.get(id);
  if (f) return f;
  f = new Float32Array(size * size);
  let amp = 0.5, total = 0;
  for (let o = 0, c = cells; o < octaves && c <= size; o++, c *= 2, amp *= 0.55) {
    const lattice = Float32Array.from({ length: c * c }, (_, i) => hash(i % c, Math.floor(i / c), o));
    total += amp;
    for (let y = 0; y < size; y++) {
      const v = (y / size) * c, iy = Math.floor(v), fy = v - iy, ty = fy * fy * (3 - 2 * fy), r0 = iy * c, r1 = ((iy + 1) % c) * c;
      for (let x = 0; x < size; x++) {
        const u = (x / size) * c, ix = Math.floor(u), fx = u - ix, tx = fx * fx * (3 - 2 * fx), jx = (ix + 1) % c;
        const a = lattice[r0 + ix] + (lattice[r0 + jx] - lattice[r0 + ix]) * tx, b = lattice[r1 + ix] + (lattice[r1 + jx] - lattice[r1 + ix]) * tx;
        f[y * size + x] += amp * (a + (b - a) * ty);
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

/** Colour, normal and occlusion/roughness pictures of a patterned surface; one tile of `s.tex.m` metres, `size` pixels wide. Row 0 is v = 0. */
export function surfacePixels(s: Surface, size = N) {
  const { kind, m, cells = 64, bump = 0.2, seam, n = 1 } = s.tex!;
  const c1 = s.c, c2 = s.c2 ?? s.c;
  const grainField = field(64, 2, size);
  const fine = field(Math.min(256, Math.max(8, Math.round(cells / 2))), 3, size), large = field(8, 4, size);
  const mix = new Float32Array(size * size), height = new Float32Array(size * size), joint = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    if (kind === 'wood') {
      // Long grain along the texture's x axis, slightly wavy.
      const v = y / size + (large[i] - 0.5) * 0.02, grain = grainField[(Math.floor(v * size * 2 + size * 2) % size) * size + (x >> 4)];
      const rings = 0.5 + 0.5 * Math.sin((v * 16 + large[((y >> 2) % size) * size + (x >> 4)] * 1.6) * Math.PI * 2);
      mix[i] = 0.35 * rings + 0.65 * grain;
      height[i] = grain * 0.6 + rings * 0.15;
    } else if (kind === 'brushed') {
      // Hairlines along x, each a pixel wide; they fade out and set in again somewhere else.
      const part = (x / size) * 4, k = Math.floor(part), f = fract(part), line = hash(y, k, 1) * (1 - f) + hash(y, (k + 1) % 4, 1) * f;
      mix[i] = 0.5 * line + 0.25 * grainField[y * size + (x >> 5)] + 0.25 * large[i];
      height[i] = line;
    } else if (kind === 'weave') {
      const u = (x / size) * n, v = (y / size) * n, over = (Math.floor(u) + Math.floor(v)) % 2;
      const thread = over ? Math.sin(fract(u) * Math.PI) : Math.sin(fract(v) * Math.PI);
      mix[i] = 0.6 * thread + 0.4 * fine[i];
      height[i] = thread;
    } else if (kind === 'planks') {
      // Boards along x, two per row and tile; every one has its own tone and grain.
      const v = (y / size) * n, row = Math.floor(v), u = (x / size) * 2 + hash(row, 3, 7) * 2, board = (Math.floor(u) % 2) + row * 2;
      const edge = Math.min(Math.min(fract(v), 1 - fract(v)) * (m / n), Math.min(fract(u), 1 - fract(u)) * (m / 2)), shift = Math.floor(hash(board, 1, 2) * size);
      joint[i] = 1 - smoothstep(edge, 0.0006, 0.0016 + m / size);
      const grain = grainField[((y * 2 + shift) % size) * size + (((x + shift) % size) >> 4)], rings = 0.5 + 0.5 * Math.sin((fract(v) * 5 + large[((y + shift) % size) * size + (((x >> 2) + shift) % size)] * 3.2) * Math.PI * 2);
      mix[i] = 0.42 * hash(board, 5, 1) + 0.36 * grain + 0.22 * rings;
      height[i] = (1 - joint[i]) * 0.9 + grain * 0.35;
    } else if (kind === 'bricks') {
      // Running bond, three courses to the width of a brick, under a thick coat of paint.
      const row = Math.floor((y / size) * 3 * n), v = fract((y / size) * 3 * n), u = (x / size) * n + (row % 2) / 2, brick = Math.floor(u) % n + row * n, wide = m / n, high = m / n / 3;
      const edge = Math.min(Math.min(v, 1 - v) * high, Math.min(fract(u), 1 - fract(u)) * wide) + (fine[i] - 0.5) * 0.0028;
      joint[i] = 1 - smoothstep(edge, 0.0024, 0.0068);
      mix[i] = 0.4 * hash(brick, 2, 5) + 0.3 * fine[i] + 0.3 * large[i];
      height[i] = (1 - joint[i]) * (0.72 + 0.28 * hash(brick, 7, 3)) + fine[i] * 0.22;
    } else if (kind === 'checker') {
      const u = (x / size) * n, v = (y / size) * n, edge = Math.min(fract(u), fract(v), 1 - fract(u), 1 - fract(v)) * (m / n), tone = hash(Math.floor(u), Math.floor(v), 4);
      joint[i] = 1 - smoothstep(edge, 0.0006, 0.0014 + m / size);
      // Worn tiles: the light ones have veins and grime, the dark ones lighter flecks.
      const vein = smoothstep(Math.abs(large[((y + Math.floor(tone * size)) % size) * size + x] - 0.5), 0.03, 0) * 0.07;
      mix[i] = (Math.floor(u) + Math.floor(v)) % 2 ? 0.93 + 0.05 * tone - 0.07 * fine[i] : 0.03 + 0.1 * tone + 0.12 * fine[i] + vein;
      height[i] = (1 - joint[i]) * 0.8 + fine[i] * 0.2;
    } else if (kind === 'tiles' || kind === 'keys') {
      const u = fract((x / size) * n), v = fract((y / size) * n), edge = Math.min(u, v, 1 - u, 1 - v) * (m / n);
      const gap = kind === 'keys' ? 0.0016 : 0.0022;
      joint[i] = 1 - smoothstep(edge, gap * 0.5, gap * 1.5 + m / size);
      const tone = kind === 'tiles' ? hash(Math.floor((x / size) * n), Math.floor((y / size) * n), 3) * 0.35 : 0;
      mix[i] = 0.6 * fine[i] + 0.2 * large[i] + tone;
      height[i] = (1 - joint[i]) * (kind === 'keys' ? 1 : 0.8) + fine[i] * (kind === 'keys' ? 0.02 : 0.35);
    } else {
      mix[i] = 0.65 * fine[i] + 0.35 * large[i];
      height[i] = fine[i];
    }
  }
  const color = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4), orm = new Uint8Array(size * size * 4);
  const strength = (bump * 2.2 * size) / N, range = surfaceRange(s), place = (v: number, [lo, hi]: readonly [number, number] | readonly number[]) => (hi > lo ? 255 * Math.min(1, Math.max(0, (v - lo) / (hi - lo))) : 0);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, j = i * 4, t = mix[i], g = joint[i];
    for (let c = 0; c < 3; c++) {
      const v = c1[c] + (c2[c] - c1[c]) * t;
      color[j + c] = place(seam ? v + (seam[c] - v) * g : v, [range.color[0][c], range.color[1][c]]);
    }
    const dx = (height[y * size + ((x + 1) % size)] - height[y * size + ((x + size - 1) % size)]) * strength;
    const dy = (height[((y + 1) % size) * size + x] - height[((y + size - 1) % size) * size + x]) * strength;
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
export const BURST = { columns: 12, rows: 12, points: [104, 140], /** Middle of the grid along x. */ x: -0.5, size: [15.6, 21.2], seconds: 12, /** The first moments get more frames than the last ones. */ ease: 1.5, /** Range of the depths. */ height: [0, 1.05], /** Steepest slope. */ slope: 2 } as const;
/** Seconds after the burst that a frame shows. */
export const burstTime = (frame: number) => BURST.seconds * (frame / (BURST.columns * BURST.rows - 1)) ** BURST.ease;
