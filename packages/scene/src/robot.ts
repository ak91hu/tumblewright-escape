import type { Builder } from './builder.ts';

/** Base and torso, standing on the origin and facing +y. */
export function robotBody(b: Builder) {
  b.cyl('rubber', [0, 0, 0.05], 0.195, 0.06, { segs: 48 });
  b.lathe('shell', [0, 0, 0], [[0.185, 0.03], [0.19, 0.04], [0.19, 0.172], [0.17, 0.195], [0.152, 0.2], [0.148, 0.23], [0.12, 0.52], [0.105, 0.535], [0, 0.537]], 56);
  for (const s of [-1, 1]) {
    b.cyl('rubber', [s * 0.168, 0, 0.065], 0.065, 0.045, { segs: 28, rot: [0, Math.PI / 2, 0] });
    b.cyl('alu', [s * 0.192, 0, 0.065], 0.03, 0.004, { segs: 20, rot: [0, Math.PI / 2, 0] });
  }
  b.cyl('robotDark', [0, 0, 0.56], 0.04, 0.08, { segs: 24 });
  // Sensor bar and tray.
  b.box('robotDark', [0, 0.146, 0.27], [0.11, 0.012, 0.022], { bevel: 0.004, rot: [0.1, 0, 0] });
  b.box('robotDark', [0, 0.17, 0.43], [0.2, 0.13, 0.012], { bevel: 0.004 });
  b.box('robotDark', [0, 0.123, 0.41], [0.05, 0.05, 0.03], { bevel: 0.004 });
  for (const [x, y, w, d] of [[0, 0.234, 0.2, 0.006], [-0.097, 0.17, 0.006, 0.13], [0.097, 0.17, 0.006, 0.13]]) b.box('alu', [x, y, 0.441], [w, d, 0.012], { bevel: 0.002 });
}
export const robotLed = (b: Builder) => b.cyl('led', [0, 0, 0.186], 0.1915, 0.012, { segs: 56, open: true });

/** Head with its origin at the neck joint (0.58 m above the floor). */
export function robotHead(b: Builder) {
  b.box('shell', [0, 0, 0.09], [0.27, 0.2, 0.17], { bevel: 0.045 });
  b.box('robotDark', [0, 0.094, 0.09], [0.215, 0.02, 0.125], { bevel: 0.009 });
  b.label('robotFace', [0, 0.1045, 0.09], [0.2, 0.11], Math.PI);
  b.cyl('alu', [0.09, -0.03, 0.2], 0.003, 0.06, { segs: 8 });
  b.cyl('robotDark', [0.09, -0.03, 0.232], 0.006, 0.01, { segs: 12 });
}

export function buildingKey(b: Builder) {
  b.cyl('brass', [0, 0, 0.004], 0.016, 0.003, { segs: 24 });
  b.box('brass', [0, 0.04, 0.004], [0.008, 0.055, 0.003], { bevel: 0.001 });
  for (const [y, w] of [[0.05, 0.011], [0.058, 0.008], [0.065, 0.012]]) b.box('brass', [0.006, y, 0.004], [w, 0.004, 0.003], { bevel: 0 });
  for (const x of [-0.0035, 0.0035]) b.box('alu', [x, -0.0175, 0.004], [0.0012, 0.014, 0.0012], { bevel: 0 });
  b.box('drumRed', [0, -0.045, 0.004], [0.028, 0.05, 0.004], { bevel: 0.002 });
}
