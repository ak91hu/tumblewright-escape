// Draws the pictures of the patterned surfaces for the texture encoder: <surface>.color|normal|orm.png
// Usage: node tools/assets/textures.mjs <folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import { N, PALETTE, SHARP, surface, surfacePixels } from '../../packages/scene/src/index.ts';
import { png } from './png.mjs';

const out = process.argv[2];
mkdirSync(out, { recursive: true });
for (const name of Object.keys(PALETTE)) {
  const s = surface(name);
  // Surfaces with plain noise share one small map, which the game mixes in its shaders.
  if (!s.tex || s.tex.kind === 'noise') continue;
  for (const [size, id] of [[N, name], ...(SHARP.includes(name) ? [[2 * N, `${name}.fine`]] : [])]) for (const [kind, pixels] of Object.entries(surfacePixels(s, size))) writeFileSync(`${out}/${id}.${kind}.png`, png(pixels, size, size, 4));
}
