import type { Builder, V3 } from './builder.ts';
import type { MaterialName } from './palette.ts';
import { screws } from './fittings.ts';
import { tube } from './ruin.ts';

/** Outline of the torso: radius at a height. */
const waist = (z: number) => 0.148 + ((0.12 - 0.148) * (z - 0.23)) / 0.29;
/** A piece of skin on the torso, `lift` metres above it; angle 0 looks to +y. */
function skin(b: Builder, m: MaterialName, [z0, z1]: [number, number], [a0, a1]: [number, number], lift: number) {
  const n = b.segs(12), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], slope = 0.0965;
  // The last ring folds back onto the torso, so that the piece shows its thickness.
  const rows: [number, number][] = [[z0, 0], [z0 + 0.0008, lift], [z1 - 0.0008, lift], [z1, 0]], turns = [a0, ...Array.from({ length: n + 1 }, (_, i) => a0 + 0.004 + ((a1 - a0 - 0.008) * i) / n), a1];
  rows.forEach(([z, up], j) => turns.forEach((a, i) => {
    const r = waist(z) + (i === 0 || i === turns.length - 1 ? 0 : up);
    pos.push(Math.sin(a) * r, Math.cos(a) * r, z); nor.push(Math.sin(a), Math.cos(a), slope); uv.push(a * 0.13, z);
    if (i && j) { const q = j * turns.length + i; idx.push(q - turns.length - 1, q, q - turns.length, q - turns.length - 1, q - 1, q); }
  }));
  b.mesh(m, pos, uv, idx, [0, 0, 0], [0, 0, 0], nor);
}

/** Base and torso, standing on the origin and facing +y. */
export function robotBody(b: Builder) {
  b.cyl('rubber', [0, 0, 0.05], 0.187, 0.06, { segs: 48 });
  // The base; a bumper of rubber runs around it.
  b.lathe('shell', [0, 0, 0], [[0.18, 0.03], [0.186, 0.032], [0.19, 0.038], [0.19, 0.168], [0.188, 0.174], [0.172, 0.1935], [0.166, 0.196], [0.154, 0.1965]], 64);
  b.lathe('rubber', [0, 0, 0], [[0.1895, 0.092], [0.1925, 0.094], [0.1935, 0.098], [0.1935, 0.112], [0.1925, 0.116], [0.1895, 0.118]], 64);
  // An open joint, then the torso in two parts with another joint between them.
  b.lathe('robotDark', [0, 0, 0], [[0.158, 0.194], [0.1475, 0.196], [0.1475, 0.21]], 48);
  b.lathe('shell', [0, 0, 0], [[0.149, 0.2015], [0.1515, 0.203], [0.1515, 0.212], [0.148, 0.23], [waist(0.3965), 0.3965], [waist(0.398) - 0.0012, 0.398], [waist(0.398) - 0.005, 0.3982]], 64);
  b.lathe('robotDark', [0, 0, 0], [[waist(0.4) - 0.0045, 0.396], [waist(0.4) - 0.0045, 0.403]], 48);
  b.lathe('shell', [0, 0, 0], [[waist(0.401) - 0.005, 0.4008], [waist(0.401) - 0.0012, 0.401], [waist(0.4025), 0.4025], [0.1205, 0.514], [0.1165, 0.5265], [0.107, 0.5345], [0.09, 0.537], [0, 0.5372]], 64);
  for (const s of [-1, 1]) {
    // Wheel in its arch: a tyre with shoulders and grooves, a hub with its cap and bolts.
    const turn: V3 = [0, (s * Math.PI) / 2, 0];
    b.lathe('robotDark', [s * 0.17, 0, 0.065], [[0.071, 0], [0.071, 0.0205], [0.0685, 0.0215], [0.0675, 0.0195], [0.0675, 0]], 40, turn);
    b.lathe('rubber', [s * 0.168, 0, 0.065], [[0.05, -0.022], [0.062, -0.022], [0.065, -0.018], [0.065, -0.005], [0.0632, -0.004], [0.0632, -0.001], [0.065, 0], [0.065, 0.009], [0.0632, 0.01], [0.0632, 0.013], [0.065, 0.014], [0.064, 0.0205], [0.059, 0.0235], [0.044, 0.0235], [0.042, 0.02]], 40, turn);
    b.lathe('alu', [s * 0.168, 0, 0.065], [[0.0425, 0.017], [0.0425, 0.0225], [0.0405, 0.0245], [0.037, 0.0245], [0.034, 0.0195], [0.018, 0.0195], [0.016, 0.0255], [0.013, 0.0265], [0, 0.0265]], 32, turn);
    b.in([s * 0.1875, 0, 0.065], (s * Math.PI) / 2, () => screws(b, [0, 1, 2, 3, 4].map((k) => [0.026 * Math.cos(k * 1.2566), 0.026 * Math.sin(k * 1.2566)]), { r: 0.0035, m: 'robotDark' }));
    // Seams of the side panels and what holds them.
    b.trim(() => skin(b, 'robotDark', [0.236, 0.392], [s * 1.62 - 0.0065, s * 1.62 + 0.0065], 0.0011));
  }
  // Neck in a bellows.
  b.lathe('rubber', [0, 0, 0.533], [[0.052, 0], [0.052, 0.006], ...[0, 1, 2, 3].flatMap((k): [number, number][] => [[0.046, 0.009 + k * 0.012], [0.041, 0.015 + k * 0.012]]), [0.044, 0.056], [0.044, 0.064]], 32);
  // Dark glass on the chest; two lenses sit deep in their barrels behind it.
  skin(b, 'robotDark', [0.252, 0.296], [-0.5, 0.5], 0.0022);
  for (const s of [-1, 1]) {
    const a = s * 0.27, r = waist(0.274) + 0.0015, at: V3 = [Math.sin(a) * r, Math.cos(a) * r, 0.274];
    b.lathe('alu', at, [[0.0135, 0], [0.0145, 0.004], [0.0125, 0.0055], [0.0115, 0.0045], [0.0105, -0.004]], 28, [-Math.PI / 2 + 0.0965, 0, -a]);
    b.lathe(b.lean ? 'robotDark' : 'screenOff', at, [[0.0112, -0.0035], [0.008, 0.0005], [0.004, 0.002], [0, 0.0024]], 24, [-Math.PI / 2 + 0.0965, 0, -a]);
  }
  b.trim(() => skin(b, 'led', [0.272, 0.276], [-0.016, 0.016], 0.003));
  // Service door on the back: a joint around it, slots for the air, four screws.
  skin(b, 'robotDark', [0.243, 0.388], [Math.PI - 0.62, Math.PI + 0.62], 0.0011);
  skin(b, 'shell', [0.2455, 0.3855], [Math.PI - 0.603, Math.PI + 0.603], 0.0026);
  for (let k = 0; k < 6; k++) b.trim(() => skin(b, 'robotDark', [0.262 + k * 0.011, 0.267 + k * 0.011], [Math.PI - 0.34, Math.PI + 0.34], 0.0038));
  b.trim(() => { for (const s of [-1, 1]) for (const z of [0.256, 0.375]) { const a = Math.PI + s * 0.53, r = waist(z) + 0.0025; b.pose([Math.sin(a) * r, Math.cos(a) * r, z], [0, 0, Math.PI - a], () => b.pose([0, 0, 0], [0.0965, 0, 0], () => screws(b, [[0, 0]], { r: 0.0038 }))); } });
  // Contacts where it charges.
  b.trim(() => { for (const s of [-1, 1]) b.box('alu', [s * 0.022, -0.1895, 0.066], [0.02, 0.004, 0.012], { bevel: 0.001 }); });
  // Tray on its bracket, with a ribbed mat between the rails.
  b.box('robotDark', [0, 0.17, 0.43], [0.2, 0.13, 0.012], { round: 0.005 });
  b.box('robotDark', [0, 0.126, 0.407], [0.06, 0.05, 0.036], { round: 0.008 });
  for (const [x, y, w, d] of [[0, 0.234, 0.2, 0.006], [-0.097, 0.17, 0.006, 0.13], [0.097, 0.17, 0.006, 0.13]]) b.box('alu', [x, y, 0.441], [w, d, 0.012], { round: 0.0025 });
  b.trim(() => { for (let k = 0; k < 9; k++) b.box('rubber', [-0.08 + k * 0.02, 0.17, 0.4364], [0.012, 0.115, 0.0016], { bevel: 0.0007 }); });
}
export const robotLed = (b: Builder) => b.cyl('led', [0, 0, 0.186], 0.1915, 0.012, { segs: 56, open: true });

/** Head with its origin at the neck joint (0.58 m above the floor). */
export function robotHead(b: Builder) {
  b.box('shell', [0, 0, 0.09], [0.27, 0.2, 0.17], { round: 0.045, steps: 5 });
  // The joint between its two halves.
  const w = 0.135, h = 0.085, r = 0.045, ring = Array.from({ length: 41 }, (_, i): V3 => { const a = (i / 40) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * (w - r) * (Math.abs(c) > 1e-6 ? 1 : 0) + c * r, -0.012, 0.09 + Math.sign(s) * (h - r) * (Math.abs(s) > 1e-6 ? 1 : 0) + s * r]; });
  b.trim(() => tube(b, 'robotDark', ring, 0.0011, 5));
  // Mask, and the frame that stands out around the screen.
  b.box('robotDark', [0, 0.094, 0.09], [0.215, 0.02, 0.125], { round: 0.009, steps: 3 });
  for (const s of [-1, 1]) { b.box('robotDark', [s * 0.1032, 0.104, 0.09], [0.0062, 0.003, 0.1165], { round: 0.0014 }); b.box('robotDark', [0, 0.104, 0.09 + s * 0.0572], [0.2, 0.003, 0.0062], { round: 0.0014 }); }
  b.label('robotFace', [0, 0.1045, 0.09], [0.2, 0.11], Math.PI);
  // Ears: a ring of metal around a grille.
  for (const s of [-1, 1]) {
    b.lathe('alu', [s * 0.134, -0.012, 0.09], [[0.031, -0.002], [0.031, 0.002], [0.0285, 0.0036], [0.026, 0.002], [0.026, -0.001]], 32, [0, (s * Math.PI) / 2, 0]);
    b.cyl('robotDark', [s * 0.1345, -0.012, 0.09], 0.0265, 0.002, { segs: 28, rot: [0, Math.PI / 2, 0] });
    b.trim(() => { for (let k = -2; k <= 2; k++) b.box('alu', [s * 0.1362, -0.012, 0.09 + k * 0.0088], [0.0016, 2 * Math.sqrt(0.0255 ** 2 - (k * 0.0088) ** 2), 0.0022], { bevel: 0.0005 }); });
  }
  b.lathe('robotDark', [0.09, -0.03, 0.17], [[0.013, 0], [0.013, 0.007], [0.009, 0.0105], [0.004, 0.012], [0.004, 0.016]], 20);
  b.cyl('alu', [0.09, -0.03, 0.2], 0.003, 0.06, { segs: 10 });
  b.sphere('robotDark', [0.09, -0.03, 0.233], 0.006, [1, 1, 1], 12);
}

export function buildingKey(b: Builder) {
  b.cyl('brass', [0, 0, 0.004], 0.016, 0.003, { segs: 24 });
  b.box('brass', [0, 0.04, 0.004], [0.008, 0.055, 0.003], { bevel: 0.001 });
  for (const [y, w] of [[0.05, 0.011], [0.058, 0.008], [0.065, 0.012]]) b.box('brass', [0.006, y, 0.004], [w, 0.004, 0.003], { bevel: 0 });
  for (const x of [-0.0035, 0.0035]) b.box('alu', [x, -0.0175, 0.004], [0.0012, 0.014, 0.0012], { bevel: 0 });
  b.box('drumRed', [0, -0.045, 0.004], [0.028, 0.05, 0.004], { bevel: 0.002 });
}
