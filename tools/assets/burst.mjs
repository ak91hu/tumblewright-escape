// Writes the flood that breaks through the fire door as a vertex animation texture: 90 frames of 120 x 96 points in one
// picture. Red: height of the water body, green and blue: its slope along x and y. The rim at the front and the foam are
// too narrow for this grid; the shader adds them. Shapes: flood.py, h_office and f_office.
// Usage: node tools/assets/burst.mjs <folder>   -> burst.vat.png
import { mkdirSync, writeFileSync } from 'node:fs';
import { BURST, field, N } from '../../packages/scene/src/index.ts';
import { png } from './png.mjs';

const { columns, rows, points: [w, h], size: [width, depth], seconds, height, slope } = BURST, frames = columns * rows;
const soft = field(8, 4), medium = field(32, 3), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const noise = (f, u, v) => {
  const x = u * N - 0.5, y = v * N - 0.5, ix = Math.floor(x), iy = Math.floor(y), at = (i, j) => f[(((iy + j) % N) + N) % N * N + (((ix + i) % N) + N) % N];
  return mix(mix(at(0, 0), at(1, 0), x - ix), mix(at(0, 1), at(1, 1), x - ix), y - iy);
};
/** Height of the water body at a point: x from the middle of the door, y into the room, in metres. */
function body(x, y, t) {
  const at = Math.max(y, 0), wide = mix(0.495, at * 0.95 + 0.4, smooth(0.15, 0.3, at)), u = Math.abs(x) / wide;
  const chop = Math.sin(x * 6 + t * 5) * Math.sin(y * 4.6 - t * 9) * 0.014 + (noise(soft, x * 0.2, y * 0.13 - t * 0.28) - 0.5) * 0.07 + (noise(medium, x * 0.16, y * 0.1 - t * 0.2) - 0.5) * 0.016;
  return (Math.exp(-at / 0.5) * 0.36 + 0.03) * Math.max(0, 1 - Math.min(u, 1) ** 4) ** 0.6 + chop;
}
const W = columns * w, pixels = new Uint8Array(W * rows * h * 3), E = 0.03, byte = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255);
for (let f = 0; f < frames; f++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
  const t = (f / (frames - 1)) * seconds, x = ((i + 0.5) / w - 0.5) * width, y = ((j + 0.5) / h) * depth, z = body(x, y, t);
  const at = ((Math.floor(f / columns) * h + j) * W + (f % columns) * w + i) * 3;
  pixels.set([byte((z - height[0]) / (height[1] - height[0])), byte((body(x + E, y, t) - z) / E / slope / 2 + 0.5), byte((body(x, y + E, t) - z) / E / slope / 2 + 0.5)], at);
}
const out = process.argv[2];
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/burst.vat.png`, png(pixels, W, rows * h, 3));
