// Compresses the light probes of a stage for the download: node tools/assets/pack.mjs <stage>
// Half floats of neighbours share their high bytes; these come first, the low bytes follow.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
const file = fileURLToPath(new URL(`../../assets-cache/${process.argv[2]}.probes`, import.meta.url)), raw = readFileSync(`${file}.bin`), n = raw.length / 2, split = Buffer.alloc(raw.length);
for (let i = 0; i < n; i++) { split[i] = raw[i * 2 + 1]; split[n + i] = raw[i * 2]; }
const packed = deflateSync(split, { level: 9 });
writeFileSync(`${file}.pack`, packed);
console.log(`${process.argv[2]}: ${raw.length} -> ${packed.length}`);
