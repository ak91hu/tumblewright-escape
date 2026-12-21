import { crc32, deflateSync } from 'node:zlib';

/** An RGB picture, or one with alpha for `depth` 4, from pixels with `step` bytes each, row 0 on top. */
export function png(pixels, width, height, step, depth = 3) {
  const chunk = (type, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, data.length + 8)), data.length + 8); return b; };
  const head = Buffer.alloc(13), stride = width * depth + 1, rows = Buffer.alloc(height * stride);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = depth === 4 ? 6 : 2;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let c = 0; c < depth; c++) rows[y * stride + 1 + x * depth + c] = pixels[(y * width + x) * step + c];
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
