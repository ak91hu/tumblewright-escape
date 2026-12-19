// Draws the pictures of the patterned surfaces for the texture encoder: <surface>.color|normal|orm.png
// Usage: node tools/assets/textures.mjs <folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import { N, PALETTE, surface, surfacePixels } from '../../packages/scene/src/index.ts';
import { png } from './png.mjs';

const out = process.argv[2];
mkdirSync(out, { recursive: true });
for (const name of Object.keys(PALETTE)) {
  const s = surface(name);
  // Surfaces with plain noise share one small map, which the game mixes in its shaders.
  if (s.tex && s.tex.kind !== 'noise') for (const [kind, pixels] of Object.entries(surfacePixels(s))) writeFileSync(`${out}/${name}.${kind}.png`, png(pixels, N, N, 4));
}
