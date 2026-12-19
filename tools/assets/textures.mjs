// Draws the pictures of the patterned surfaces for the texture encoder: <surface>.color|normal|orm.png
// Usage: node tools/assets/textures.mjs <folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { N, PALETTE, surface, surfacePixels } from '../../packages/scene/src/index.ts';

function png(rgba) {
  const chunk = (type, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, data.length + 8)), data.length + 8); return b; };
  const head = Buffer.alloc(13), rows = Buffer.alloc(N * (N * 3 + 1));
  head.writeUInt32BE(N, 0); head.writeUInt32BE(N, 4); head[8] = 8; head[9] = 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 3; c++) rows[y * (N * 3 + 1) + 1 + x * 3 + c] = rgba[(y * N + x) * 4 + c];
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const out = process.argv[2];
mkdirSync(out, { recursive: true });
for (const name of Object.keys(PALETTE)) {
  const s = surface(name);
  // Surfaces with plain noise share one small map, which the game mixes in its shaders.
  if (s.tex && s.tex.kind !== 'noise') for (const [kind, pixels] of Object.entries(surfacePixels(s))) writeFileSync(`${out}/${name}.${kind}.png`, png(pixels));
}
