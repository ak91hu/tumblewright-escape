/**
 * The camera of the sorting machine: a real linear classifier that learns from a handful of small pictures. It runs in
 * the browser for practice and on the server for the exam. Plain arithmetic only, so both get the same numbers.
 */
export type Tag = 'fragile' | 'sturdy';
/** What a parcel looks like from above. */
export interface Parcel {
  id: string;
  mark: 'glass' | 'weight';
  tape: 'red' | 'blue';
  card: 'brown' | 'white';
  mat: 'dark' | 'light';
  /** Corner of the sticker. */
  spot: 'left' | 'right';
  /** Decides the grain, the brightness and the address. */
  seed: number;
}
/** A picture for the training, with the word that somebody has written on it. */
export interface Photo extends Parcel { tag: Tag }
export interface Verdict { said: Tag; /** 0 to 1. */ sure: number; right: boolean }
export interface Model { weights: Float64Array; bias: number; mean: Float64Array }

export const W = 24, H = 16;
/** Pixels that one tile of the heat map covers. */
export const TILE = 2;
const SIZE = W * H * 3;
type RGB = readonly [number, number, number];

const MAT: Record<Parcel['mat'], RGB> = { dark: [0.15, 0.17, 0.2], light: [0.6, 0.62, 0.6] };
const CARD: Record<Parcel['card'], RGB> = { brown: [0.62, 0.45, 0.28], white: [0.84, 0.83, 0.79] };
const TAPE: Record<Parcel['tape'], RGB> = { red: [0.74, 0.13, 0.1], blue: [0.1, 0.3, 0.68] };
const STICKER: RGB = [0.95, 0.95, 0.93], INK: RGB = [0.08, 0.08, 0.1];
export const MARKS: Record<Parcel['mark'], readonly string[]> = {
  glass: ['#####', '.###.', '..#..', '..#..', '.###.'],
  weight: ['.###.', '.#.#.', '#####', '#####', '#####'],
};
/** Places in the picture, in pixels: [x, y, width, height]. */
export const BOX = [3, 2, 18, 12] as const, STRIP = [3, 7, 18, 2] as const, ADDRESS = [12, 10, 7, 3] as const;
export const STICKERS: Record<Parcel['spot'], readonly [number, number, number, number]> = { left: [4, 2, 5, 5], right: [15, 2, 5, 5] };

export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Number from a text, for seeds. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
export const truth = (p: Parcel): Tag => (p.mark === 'glass' ? 'fragile' : 'sturdy');

const inside = ([x, y, w, h]: readonly [number, number, number, number], px: number, py: number) => px >= x && px < x + w && py >= y && py < y + h;
/** What the camera sees: a few hundred coloured pixels. */
export function pixels(p: Parcel): Float64Array {
  const r = random(p.seed), out = new Float64Array(SIZE), light = 0.94 + 0.12 * r(), sticker = STICKERS[p.spot];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = MAT[p.mat];
    if (inside(BOX, x, y)) c = CARD[p.card];
    if (inside(STRIP, x, y)) c = TAPE[p.tape];
    if (inside(ADDRESS, x, y)) c = y % 2 || r() < 0.35 ? STICKER : INK;
    if (inside(sticker, x, y)) c = MARKS[p.mark][y - sticker[1]][x - sticker[0]] === '#' ? INK : STICKER;
    const grain = (r() - 0.5) * 0.08;
    for (let k = 0; k < 3; k++) out[(y * W + x) * 3 + k] = c[k] * light + grain;
  }
  return out;
}

/** Keeps the model from learning every grain of the pictures by heart. */
const RIDGE = 1.5;
/** Learns from the pictures: ridge regression on their pixels, solved over the examples. */
export function train(photos: Photo[]): Model {
  const n = photos.length, x = photos.map(pixels), y = photos.map((p) => (p.tag === 'fragile' ? 1 : -1)), mean = new Float64Array(SIZE), bias = y.reduce((a, b) => a + b, 0) / (n || 1);
  for (const v of x) for (let i = 0; i < SIZE; i++) mean[i] += v[i] / n;
  for (const v of x) for (let i = 0; i < SIZE; i++) v[i] -= mean[i];
  const rows = x.map((a, i) => [...x.map((b, j) => { let s = i === j ? RIDGE : 0; for (let k = 0; k < SIZE; k++) s += a[k] * b[k]; return s; }), y[i] - bias]);
  // The matrix is positive definite, so the elimination needs no pivoting.
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (j !== i) { const f = rows[j][i] / rows[i][i]; for (let k = i; k <= n; k++) rows[j][k] -= f * rows[i][k]; }
  const weights = new Float64Array(SIZE);
  x.forEach((v, i) => { const a = rows[i][n] / rows[i][i]; for (let k = 0; k < SIZE; k++) weights[k] += a * v[k]; });
  return { weights, bias, mean };
}

const score = (m: Model, v: Float64Array) => { let s = m.bias; for (let i = 0; i < SIZE; i++) s += m.weights[i] * (v[i] - m.mean[i]); return s; };
export function judge(m: Model, p: Parcel): Verdict {
  const s = score(m, pixels(p)), said: Tag = s > 0 ? 'fragile' : 'sturdy';
  return { said, sure: Math.min(1, Math.abs(s)), right: said === truth(p) };
}
/** How much every tile of the picture spoke for the answer: 0 to 1, row by row. */
export function heat(m: Model, p: Parcel): number[] {
  const v = pixels(p), out = Array.from({ length: (W / TILE) * (H / TILE) }, () => 0);
  for (let i = 0; i < SIZE; i++) { const at = Math.floor(i / 3), x = at % W, y = Math.floor(at / W); out[Math.floor(y / TILE) * (W / TILE) + Math.floor(x / TILE)] += m.weights[i] * (v[i] - m.mean[i]); }
  const sign = Math.sign(score(m, v)) || 1, most = Math.max(1e-9, ...out.map((o) => o * sign));
  return out.map((o) => Math.max(0, o * sign) / most);
}
