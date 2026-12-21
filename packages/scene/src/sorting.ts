import * as THREE from 'three';
import { type Builder, type V3 } from './builder.ts';
import { keyboard, mug } from './props.ts';
import type { MaterialName } from './palette.ts';

/** Room 3, where a machine sorts the parcels. It lies between Meeting 2 and the office of the director. */
export const SORTING = { x0: -0.8, x1: 7.2, y0: 15.2, y1: 21.2, h: 3 };
export const SORTING_DOOR = { x: 6.35, y: 15.1, w: 0.95, h: 2.1 };
export const SORTING_VOLUME = { min: [SORTING.x0, SORTING.y0, 0] as V3, max: [SORTING.x1, SORTING.y1, SORTING.h] as V3, res: [26, 20, 10] as V3 };
/** The belt runs from the hatch in the west wall to the east; `z` is its surface. */
export const BELT = { x0: SORTING.x0 - 0.1, x1: 4.35, y: SORTING.y0 + 3.55, z: 0.82, w: 0.62 };
/** The camera looks down inside the tunnel. */
export const TUNNEL = { x0: 1.5, x1: 2.4, h: 0.62 };
/** The arm pushes fragile parcels to the north; everything else runs straight on. */
export const DIVERTER = { x: 3.3, y: BELT.y - BELT.w / 2 - 0.04 };
/** Where the slides end: the padded bin and the cage. */
export const CHUTES = { fragile: { x: DIVERTER.x, y0: BELT.y + BELT.w / 2, y1: BELT.y + 1.18, z: 0.5 }, sturdy: { x0: BELT.x1, x1: BELT.x1 + 0.42, z: 0.5 } };
export const CONSOLE = { x: 2.35, y: SORTING.y0 + 2.1, z: 1.43, w: 1.08, h: 0.609 };
/** The photos that the machine learns from hang on the west wall. */
export const PHOTOS = { x: SORTING.x0 + 0.034, y: SORTING.y0 + 1.5, z: 1.58, w: 2.1, h: 1.2 };
/** Size of a parcel and of the tray that carries it. */
export const PARCEL = { w: 0.42, d: 0.28, h: 0.17, tray: [0.54, 0.4, 0.024] as V3 };

const { x0: X0, x1: X1, y0: Y0, y1: Y1, h: H } = SORTING, TOP = H + 0.06, LEVEL = [0.12, 0.72, 1.3, 1.86];

export function buildSorting(b: Builder) {
  shell(b);
  southWall(b);
  westWall(b);
  northWall(b);
  belt(b);
  tunnel(b);
  chutes(b);
  consoleDesk(b);
  bench(b);
  overhead(b);
}

function shell(b: Builder) {
  const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2, w = X1 - X0, d = Y1 - Y0;
  b.plane('epoxy', [cx, cy, 0], [w, d]);
  b.solid([cx, cy, -0.1], [w + 0.4, d + 0.4, 0.2]);
  b.plane('ceiling', [cx, cy, H], [w + 0.06, d + 0.06], true);
  if (b.baking) b.box('anthracite', [cx, cy, TOP + 0.05], [w + 0.6, d + 0.6, 0.1], { bevel: 0 });
  // The window front goes on from the office.
  for (let i = 0; i <= 4; i++) b.box('anthracite', [X1, Math.min(Y1 - 0.03, Y0 + 0.04 + i * 1.5), H / 2], [0.14, 0.06, H], { bevel: 0.003 });
  b.box('anthracite', [X1, cy, 0.05], [0.16, d, 0.1], { bevel: 0.003 });
  b.box('anthracite', [X1, cy, H - 0.05], [0.16, d, 0.1], { bevel: 0.003 });
  b.wall('glass', [X1, cy, H / 2], [d, H], -Math.PI / 2);
  b.solid([X1 + 0.05, cy, H / 2], [0.3, d, H]);
  // The marked way along the windows, and the hatched floor around the machine.
  for (const x of [5.62, 6.98]) b.box('guardYellow', [x, cy, 0.0008], [0.06, d - 0.3, 0.0016], { bevel: 0 });
  b.box('guardYellow', [2.42, BELT.y - 0.72, 0.0008], [6.34, 0.06, 0.0016], { bevel: 0 });
  for (let k = 0; k < 21; k++) b.box('guardYellow', [-0.6 + k * 0.3, BELT.y - 0.585, 0.0008], [0.055, 0.22, 0.0016], { bevel: 0, rot: [0, 0, -0.7] });
}

/** Skin of a wall with the opening of a door, and the frame around it. */
function openWall(b: Builder, m: MaterialName, door: { x: number; w: number; h: number }, y: number, face: 1 | -1, thick: number) {
  const { x, w, h } = door, l = x - w / 2, r = x + w / 2, edge = y + face * thick / 2;
  b.box(m, [(X0 + l) / 2, y, TOP / 2], [l - X0, thick, TOP], { bevel: 0, solid: true });
  b.box(m, [(r + X1) / 2, y, TOP / 2], [X1 - r, thick, TOP], { bevel: 0, solid: true });
  b.box(m, [x, y, (h + TOP) / 2], [w, thick, TOP - h], { bevel: 0 });
  b.box('anthracite', [(X0 + l - 0.07) / 2, edge + face * 0.006, 0.05], [l - X0 - 0.07, 0.012, 0.1], { bevel: 0.002 });
  for (const s of [-1, 1]) b.box('alu', [x + s * (w / 2 + 0.03), edge + face * 0.007, h / 2 + 0.03], [0.06, 0.014, h + 0.06], { bevel: 0.003 });
  b.box('alu', [x, edge + face * 0.007, h + 0.03], [w, 0.014, 0.06], { bevel: 0.003 });
}

/** A closed parcel; the machine sees the same kinds. */
function parcel(b: Builder, at: V3, [w, d, h]: V3, yaw: number, { card = 'cardboard' as MaterialName, tape = 'boxTape' as MaterialName } = {}) {
  b.in(at, yaw, () => {
    b.box(card, [0, 0, h / 2], [w, d, h], { bevel: 0.005 });
    b.box(tape, [0, 0, h + 0.0005], [w * 0.998, 0.05, 0.0014], { bevel: 0 });
    for (const s of [-1, 1]) b.box(tape, [s * (w / 2 + 0.0004), 0, h - 0.045], [0.0012, 0.05, 0.09], { bevel: 0 });
    b.box('paper', [w * 0.2, -d / 2 - 0.0005, h * 0.55], [0.1, 0.0012, 0.07], { bevel: 0 });
  });
}

function southWall(b: Builder) {
  openWall(b, 'wall', SORTING_DOOR, Y0 + 0.02, 1, 0.04);
  if (b.baking) b.box('door', [SORTING_DOOR.x, Y0 + 0.01, SORTING_DOOR.h / 2], [SORTING_DOOR.w, 0.02, SORTING_DOOR.h], { bevel: 0 });
  b.box('plasticWhite', [SORTING_DOOR.x - 0.72, Y0 + 0.046, 1.1], [0.085, 0.012, 0.085], { bevel: 0.003 });
  // Two bays of a storage rack with parcels nobody has sorted yet.
  const rack = { x: 1.62, y: Y0 + 0.3, w: 3.9, d: 0.46 }, l = rack.x - rack.w / 2;
  for (let i = 0; i <= 2; i++) for (const s of [-1, 1]) {
    b.box('notebook', [l + (i * rack.w) / 2, rack.y + s * (rack.d / 2 - 0.02), 1.08], [0.05, 0.04, 2.16], { bevel: 0.003 });
    b.box('anthracite', [l + (i * rack.w) / 2, rack.y + s * (rack.d / 2 - 0.02), 0.004], [0.09, 0.07, 0.008], { bevel: 0.001 });
  }
  for (let i = 0; i <= 2; i++) for (let k = 0; k < 4; k++) b.box('notebook', [l + (i * rack.w) / 2, rack.y, 0.35 + k * 0.52], [0.024, rack.d - 0.07, 0.024], { bevel: 0, rot: [k % 2 ? 0.5 : -0.5, 0, 0] });
  for (const z of LEVEL) {
    for (const s of [-1, 1]) b.box('tapeGoal', [rack.x, rack.y + s * (rack.d / 2 - 0.02), z - 0.045], [rack.w - 0.05, 0.03, 0.07], { bevel: 0.003 });
    b.box('cork', [rack.x, rack.y, z - 0.006], [rack.w - 0.06, rack.d - 0.06, 0.012], { bevel: 0.001 });
  }
  b.solid([rack.x, rack.y, 1.1], [rack.w, rack.d, 2.2]);
  for (const [k, z] of LEVEL.entries()) for (let bay = 0; bay < 2; bay++) {
    let x = l + 0.06 + (bay * rack.w) / 2;
    const end = x + rack.w / 2 - 0.12;
    while (true) {
      const w = b.uniform(0.2, 0.46), d = b.uniform(0.24, 0.36), h = b.uniform(0.13, k === 3 ? 0.4 : 0.34), look = { card: b.random() < 0.3 ? 'boxWhite' : 'cardboard', tape: b.pick(['boxTape', 'boxTape', 'tapeRed', 'tapeBlue'] as const) } as const, gap = b.uniform(0.015, 0.12), turn = b.uniform(-0.05, 0.05), top = b.uniform(0.7, 0.95);
      if (x + w + 0.02 > end) break;
      parcel(b, [x + w / 2 + 0.01, rack.y + 0.01, z + 0.0005], [w, d, h], turn, look);
      if (h < 0.2) parcel(b, [x + w / 2 + 0.01, rack.y + 0.01, z + h + 0.0025], [w * top, d * top, h * 0.8], -turn, { card: 'cardboard', tape: 'boxTape' });
      x += w + gap + 0.02;
    }
  }
  b.label('rackSign', [rack.x, rack.y + rack.d / 2 - 0.0035, LEVEL[2] - 0.045], [0.62, 0.058], Math.PI);
  // Fire extinguisher beside the door.
  b.cyl('pipeRed', [5.25, Y0 + 0.13, 0.95], 0.065, 0.42, { segs: 28 });
  b.sphere('pipeRed', [5.25, Y0 + 0.13, 1.16], 0.065, [1, 1, 0.5]);
  b.cyl('anthracite', [5.25, Y0 + 0.13, 1.215], 0.016, 0.06, { segs: 12 });
  b.box('anthracite', [5.25, Y0 + 0.16, 1.25], [0.03, 0.13, 0.018], { bevel: 0.004 });
  b.box('alu', [5.25, Y0 + 0.05, 0.98], [0.05, 0.02, 0.3], { bevel: 0.002 });
}

function westWall(b: Builder) {
  const cy = (Y0 + Y1) / 2, d = Y1 - Y0, l = BELT.y - 0.42, r = BELT.y + 0.42, z0 = 0.72, z1 = 1.34, x = X0 - 0.1;
  b.box('wall', [x, (Y0 + l) / 2, TOP / 2], [0.2, l - Y0, TOP], { bevel: 0 });
  b.box('wall', [x, (r + Y1) / 2, TOP / 2], [0.2, Y1 - r, TOP], { bevel: 0 });
  b.box('wall', [x, BELT.y, z0 / 2], [0.2, r - l, z0], { bevel: 0 });
  b.box('wall', [x, BELT.y, (z1 + TOP) / 2], [0.2, r - l, TOP - z1], { bevel: 0 });
  b.solid([x, cy, TOP / 2], [0.2, d, TOP]);
  // Behind the hatch it is dark.
  b.box('hole', [X0 - 0.42, BELT.y, 1.03], [0.02, 1.1, 0.9], { bevel: 0 });
  for (const s of [-1, 1]) { b.box('hole', [X0 - 0.31, BELT.y + s * 0.45, 1.03], [0.24, 0.02, 0.9], { bevel: 0 }); b.box('hole', [X0 - 0.31, BELT.y, 1.03 + s * 0.35], [0.24, 0.9, 0.02], { bevel: 0 }); }
  b.box('anthracite', [X0 + 0.006, (Y0 + l) / 2, 0.05], [0.012, l - Y0, 0.1], { bevel: 0.002 });
  b.box('anthracite', [X0 + 0.006, (r + Y1) / 2, 0.05], [0.012, Y1 - r, 0.1], { bevel: 0.002 });
  // Frame of the hatch and its curtain of rubber strips.
  for (const s of [-1, 1]) b.box('brushed', [X0 + 0.012, BELT.y + s * 0.45, (z0 + z1) / 2], [0.03, 0.06, z1 - z0 + 0.12], { bevel: 0.003 });
  for (const z of [z0 - 0.03, z1 + 0.03]) b.box('brushed', [X0 + 0.012, BELT.y, z], [0.03, 0.84, 0.06], { bevel: 0.003 });
  for (let k = 0; k < 9; k++) b.box('rubber', [X0 - 0.015 + (k % 2) * 0.006, BELT.y - 0.373 + k * 0.0932, 1.135], [0.004, 0.088, 0.4], { bevel: 0, rot: [0, 0.05 * Math.sin(k * 2.3), 0] });
  b.label('hatchSign', [X0 + 0.004, BELT.y, 1.52], [0.7, 0.16], Math.PI / 2);
  // The photos that the machine has learned from.
  b.box('alu', [X0 + 0.01, PHOTOS.y, PHOTOS.z], [0.02, PHOTOS.w + 0.05, PHOTOS.h + 0.05]);
  b.box('cork', [X0 + 0.022, PHOTOS.y, PHOTOS.z], [0.02, PHOTOS.w, PHOTOS.h], { bevel: 0 });
  b.label('photos', [PHOTOS.x, PHOTOS.y, PHOTOS.z], [PHOTOS.w - 0.02, PHOTOS.h - 0.02], Math.PI / 2);
  b.anchor('photos', [PHOTOS.x, PHOTOS.y, PHOTOS.z]);
}

function northWall(b: Builder) {
  openWall(b, 'accent', { x: SORTING_DOOR.x, w: SORTING_DOOR.w, h: SORTING_DOOR.h }, Y1 + 0.1, -1, 0.2);
  const { x, w, h } = SORTING_DOOR, l = x - w / 2;
  if (b.baking) b.box('door', [x, Y1 + 0.03, h / 2], [w, 0.04, h], { bevel: 0 });
  b.box('alu', [x, Y1 + 0.1, 0.004], [w, 0.24, 0.008], { bevel: 0.002 });
  b.label('suiteSign', [x, Y1 - 0.004, h + 0.2], [0.75, 0.15]);
  // The machine holds this door shut until it is released.
  b.box('plastic', [l - 0.3, Y1 - 0.02, 1.32], [0.36, 0.04, 0.24], { bevel: 0.008 });
  b.label('interlock', [l - 0.3, Y1 - 0.0408, 1.32], [0.33, 0.21]);
  b.anchor('suiteDoor', [x, Y1 - 0.05, 1.2]);
  for (const s of [-1, 1]) b.cyl('alu', [l - 0.3 + s * 0.1, Y1 - 0.012, 2.2], 0.01, 1.5, { segs: 10 });
  // Cage with flat cartons, beside the padded bin.
  cage(b, 4.72, Y1 - 0.42, 0);
  for (let k = 0; k < 7; k++) b.box('cardboard', [4.72, Y1 - 0.55 + k * 0.032, 0.62], [0.62, 0.012, 0.86 - (k % 3) * 0.08], { bevel: 0, rot: [-0.05, 0, 0] });
}

/** Roll cage of steel wire. */
function cage(b: Builder, x: number, y: number, yaw: number, low = false) {
  b.in([x, y, 0], yaw, () => {
    const w = 0.8, d = 0.62, h = low ? 0.62 : 1.5;
    b.box('steel', [0, 0, 0.17], [w, d, 0.03], { bevel: 0.004 });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      b.cyl('steel', [sx * (w / 2 - 0.014), sy * (d / 2 - 0.014), 0.17 + h / 2], 0.013, h, { segs: 12 });
      b.cyl('rubber', [sx * (w / 2 - 0.08), sy * (d / 2 - 0.08), 0.055], 0.055, 0.032, { segs: 20, rot: [0, Math.PI / 2, 0.3 * sx] });
      b.box('anthracite', [sx * (w / 2 - 0.08), sy * (d / 2 - 0.08), 0.13], [0.05, 0.05, 0.05], { bevel: 0.004 });
    }
    const wire = (at: V3, length: number, rot: V3) => b.cyl('steel', at, 0.0035, length, { segs: 6, rot });
    for (const s of [-1, 1]) {
      for (let k = 1; k < 8; k++) wire([s * (w / 2 - 0.014), -d / 2 + (k * d) / 8, 0.18 + h / 2], h, [0, 0, 0]);
      for (let k = 1; k <= (low ? 3 : 6); k++) wire([s * (w / 2 - 0.014), 0, 0.18 + (k * h) / (low ? 3 : 6)], d - 0.03, [Math.PI / 2, 0, 0]);
    }
    for (let k = 1; k < 10; k++) wire([-w / 2 + (k * w) / 10, d / 2 - 0.014, 0.18 + h / 2], h, [0, 0, 0]);
    for (let k = 1; k <= (low ? 3 : 6); k++) wire([0, d / 2 - 0.014, 0.18 + (k * h) / (low ? 3 : 6)], w - 0.03, [0, Math.PI / 2, 0]);
    b.solid([0, 0, h / 2], [w, d, h + 0.2]);
  });
}

function belt(b: Builder) {
  const { x0, x1, y, z, w } = BELT, len = x1 - x0, cx = (x0 + x1) / 2;
  // The belt itself moves, so it is a separate object; this is its bed.
  b.box('anthracite', [cx, y, z - 0.075], [len, w - 0.02, 0.09], { bevel: 0.004 });
  for (const s of [-1, 1]) {
    b.box('brushed', [cx, y + s * (w / 2 + 0.016), z - 0.05], [len, 0.032, 0.17], { bevel: 0.005 });
    b.box('guardYellow', [cx, y + s * (w / 2 + 0.0335), z - 0.05], [len - 0.02, 0.003, 0.035], { bevel: 0 });
    // Guide rail on short posts, open where the arm pushes to the side.
    for (const [a, c] of s > 0 ? [[x0 + 0.1, TUNNEL.x0], [TUNNEL.x1, DIVERTER.x - 0.36]] : [[x0 + 0.1, TUNNEL.x0], [TUNNEL.x1, x1]]) {
      b.cyl('chrome', [(a + c) / 2, y + s * (w / 2 + 0.01), z + 0.1], 0.009, c - a, { segs: 12, rot: [0, Math.PI / 2, 0] });
      for (let px = a + 0.08; px < c; px += 0.52) b.cyl('chrome', [px, y + s * (w / 2 + 0.01), z + 0.065], 0.006, 0.07, { segs: 8 });
    }
  }
  for (const x of [x0 + 0.06, x1 - 0.02]) b.cyl('steel', [x, y, z - 0.045], 0.042, w - 0.02, { segs: 28, rot: [Math.PI / 2, 0, 0] });
  for (const x of [0.05, 1.3, 2.62, 4.05]) {
    for (const s of [-1, 1]) {
      b.box('anthracite', [x, y + s * (w / 2 - 0.02), (z - 0.13) / 2], [0.06, 0.06, z - 0.13], { bevel: 0.004 });
      b.box('anthracite', [x, y + s * (w / 2 - 0.02), 0.006], [0.13, 0.1, 0.012], { bevel: 0.002 });
      b.cyl('chrome', [x + 0.045, y + s * (w / 2 - 0.02), 0.014], 0.008, 0.012, { segs: 6 });
    }
    b.box('anthracite', [x, y, 0.26], [0.04, w - 0.1, 0.04], { bevel: 0.003 });
  }
  // Motor with its gear box under the frame.
  b.cyl('notebook', [0.68, y - 0.1, 0.5], 0.085, 0.3, { segs: 28, rot: [0, Math.PI / 2, 0] });
  for (let k = 0; k < 7; k++) b.cyl('notebook', [0.57 + k * 0.034, y - 0.1, 0.5], 0.094, 0.007, { segs: 28, rot: [0, Math.PI / 2, 0] });
  b.box('anthracite', [0.9, y - 0.1, 0.52], [0.15, 0.17, 0.2], { bevel: 0.012 });
  b.box('anthracite', [0.9, y - 0.1, 0.665], [0.1, 0.1, 0.1], { bevel: 0.004 });
  b.solid([cx, y, 0.45], [len, w + 0.08, 0.95]);
  // Emergency stop on the frame.
  b.box('guardYellow', [3.98, y - w / 2 - 0.07, z - 0.05], [0.09, 0.08, 0.09], { bevel: 0.006 });
  b.cyl('drumRed', [3.98, y - w / 2 - 0.125, z - 0.05], 0.027, 0.03, { segs: 24, rot: [Math.PI / 2, 0, 0] });
}

function tunnel(b: Builder) {
  const { x0, x1, h } = TUNNEL, { y, z, w } = BELT, cx = (x0 + x1) / 2, len = x1 - x0, side = w / 2 + 0.09, top = z + h;
  for (const s of [-1, 1]) {
    b.box('cabinetGrey', [cx, y + s * side, z + h / 2 - 0.06], [len, 0.05, h + 0.12], { bevel: 0.008 });
    // Light strips along the inner edges.
    b.box('panel', [cx, y + s * (side - 0.032), top - 0.07], [len - 0.16, 0.012, 0.035], { bevel: 0 });
    b.box('guardYellow', [x0 + 0.05, y + s * (side + 0.0262), z + h / 2 - 0.06], [0.035, 0.0024, h - 0.02], { bevel: 0 });
    b.box('guardYellow', [x1 - 0.05, y + s * (side + 0.0262), z + h / 2 - 0.06], [0.035, 0.0024, h - 0.02], { bevel: 0 });
  }
  b.box('cabinetGrey', [cx, y, top + 0.03], [len, side * 2 + 0.05, 0.06], { bevel: 0.008 });
  for (const x of [x0 + 0.012, x1 - 0.012]) for (let k = 0; k < 7; k++) b.box('rubber', [x, y - 0.273 + k * 0.091, top - 0.1], [0.004, 0.086, 0.2], { bevel: 0 });
  // The camera: a lens that looks down, its housing on the roof.
  b.box('anthracite', [cx, y, top + 0.12], [0.2, 0.17, 0.12], { bevel: 0.01 });
  for (let k = 0; k < 5; k++) b.box('anthracite', [cx, y - 0.05 + k * 0.025, top + 0.19], [0.17, 0.008, 0.02], { bevel: 0 });
  b.cyl('anthracite', [cx, y, top - 0.045], 0.045, 0.09, { segs: 28 });
  b.cyl('screenOff', [cx, y, top - 0.091], 0.034, 0.002, { segs: 28 });
  // What the camera sees, on a screen above the tunnel.
  for (const s of [-1, 1]) b.box('anthracite', [cx + s * 0.26, y - 0.13, top + 0.16], [0.03, 0.03, 0.2], { bevel: 0.003 });
  b.box('plastic', [cx, y - 0.15, top + 0.46], [0.78, 0.05, 0.5], { bevel: 0.01 });
  b.label('eye', [cx, y - 0.1757, top + 0.46], [0.74, 0.46]);
  b.anchor('eye', [cx, y - 0.18, top + 0.46]);
  b.solid([cx, y, z + 0.4], [len, side * 2 + 0.05, 1.7]);
  // Post of the signal lamp; the lamp itself changes its colour.
  b.cyl('alu', [x1 - 0.1, y + 0.2, top + 0.19], 0.012, 0.26, { segs: 14 });
  b.cyl('anthracite', [x1 - 0.1, y + 0.2, top + 0.068], 0.035, 0.016, { segs: 24 });
  b.anchor('signal', [x1 - 0.1, y + 0.2, top + 0.32]);
}

/** Sheet metal that slopes from `from` to `to` (centres of its upper edge), with raised sides. */
function slide(b: Builder, from: V3, to: V3, width: number) {
  const a = new THREE.Vector3(...from), c = new THREE.Vector3(...to), dir = c.clone().sub(a), flat = Math.hypot(dir.x, dir.y), yaw = Math.atan2(dir.y, dir.x), pitch = Math.atan2(-dir.z, flat), mid = a.clone().add(c).multiplyScalar(0.5);
  b.in(mid.toArray(), yaw, () => {
    b.box('brushed', [0, 0, -0.008], [dir.length(), width, 0.008], { bevel: 0.001, rot: [0, pitch, 0] });
    for (const s of [-1, 1]) b.box('brushed', [0, s * (width / 2), 0.04], [dir.length(), 0.008, 0.12], { bevel: 0.001, rot: [0, pitch, 0] });
  });
}

function chutes(b: Builder) {
  const { fragile: f, sturdy: s } = CHUTES, { y, z, w } = BELT;
  slide(b, [f.x, f.y0 + 0.035, z - 0.015], [f.x, f.y1, f.z], 0.62);
  slide(b, [s.x0 + 0.03, y, z - 0.015], [s.x1, y, s.z + 0.08], w - 0.03);
  // The padded bin for what can break.
  const by = f.y1 + 0.3, h = 0.42;
  for (const e of [-1, 1]) { b.box('cabinetGrey', [f.x + e * 0.41, by, h / 2 + 0.05], [0.025, 0.66, h], { bevel: 0.004 }); b.box('foam', [f.x + e * 0.382, by, h / 2 + 0.07], [0.03, 0.58, h - 0.03], { bevel: 0.006 }); }
  for (const e of [-1, 1]) { b.box('cabinetGrey', [f.x, by + e * 0.3175, h / 2 + 0.05], [0.795, 0.025, h], { bevel: 0.004 }); b.box('foam', [f.x, by + e * 0.29, h / 2 + 0.07], [0.73, 0.03, h - 0.03], { bevel: 0.006 }); }
  b.box('foam', [f.x, by, 0.09], [0.73, 0.55, 0.05], { bevel: 0.008 });
  b.box('cabinetGrey', [f.x, by, 0.055], [0.795, 0.61, 0.012], { bevel: 0.002 });
  for (const ex of [-1, 1]) for (const ey of [-1, 1]) b.box('rubber', [f.x + ex * 0.36, by + ey * 0.27, 0.024], [0.06, 0.06, 0.048], { bevel: 0.004 });
  b.solid([f.x, f.y1 - 0.1, 0.4], [0.86, 1.5, 0.8]);
  b.label('binFragile', [f.x - 0.4235, by, 0.29], [0.34, 0.17], -Math.PI / 2);
  // The other parcels drop into a low cage.
  b.in([s.x1 + 0.36, y, 0], Math.PI / 2, () => cage(b, 0, 0, 0, true));
  for (const [k, [dx, dy, yaw]] of ([[-0.12, -0.18, 0.1], [0.1, 0.17, 1.5]] as V3[]).entries()) parcel(b, [s.x1 + 0.36 + dx, y + dy, 0.187], [0.32, 0.24, 0.15], yaw, { card: k ? 'boxWhite' : 'cardboard', tape: k ? 'tapeBlue' : 'boxTape' });
  b.box('plastic', [s.x1 + 0.36, y - 0.42, 0.5], [0.36, 0.01, 0.18], { bevel: 0.002 });
  b.label('binSturdy', [s.x1 + 0.36, y - 0.4255, 0.5], [0.34, 0.17]);
}

function consoleDesk(b: Builder) {
  const { x, y, z, w, h } = CONSOLE;
  b.item('desk', () => {
    b.box('cabinetGrey', [x, y + 0.04, 0.44], [0.9, 0.42, 0.84], { bevel: 0.008 });
    b.box('anthracite', [x, y + 0.04, 0.015], [0.84, 0.36, 0.03], { bevel: 0.002 });
    b.box('anthracite', [x, y - 0.06, 0.875], [1.12, 0.62, 0.03], { bevel: 0.006 });
    for (const s of [-1, 1]) { b.box('anthracite', [x + s * 0.215, y - 0.174, 0.45], [0.4, 0.008, 0.72], { bevel: 0.002 }); b.box('alu', [x + s * 0.05, y - 0.186, 0.55], [0.014, 0.016, 0.16], { bevel: 0.003 }); }
    for (let k = 0; k < 6; k++) b.box('hole', [x + 0.215, y - 0.1785, 0.18 + k * 0.025], [0.24, 0.001, 0.008], { bevel: 0 });
    b.solid([x, y - 0.04, 0.5], [1.12, 0.62, 1]);
  });
  b.box('anthracite', [x, y + 0.12, 1.02], [0.1, 0.05, 0.26], { bevel: 0.006 });
  b.box('plastic', [x, y + 0.075, z], [w + 0.05, 0.045, h + 0.05], { bevel: 0.01 });
  b.label('sorter', [x, y + 0.0517, z], [w, h]);
  b.anchor('sorter', [x, y + 0.05, z]);
  // The keyboard of the office, raised to standing height.
  b.in([0, 0, 0.1425], 0, () => { keyboard(b, x - 0.05, y - 0.2, 0.01); b.sphere('plastic', [x + 0.27, y - 0.2, 0.768], 0.03, [1, 1.7, 0.6]); mug(b, x - 0.44, y - 0.08, 0.748, 'ceramic', 0.7); });
  b.box('guardYellow', [x + 0.44, y - 0.12, 0.905], [0.11, 0.11, 0.03], { bevel: 0.005 });
  b.cyl('drumRed', [x + 0.44, y - 0.12, 0.938], 0.032, 0.036, { segs: 28 });
  b.label('consoleNote', [x - 0.36, y - 0.1785, 0.7], [0.15, 0.15], 0, 0.05);
  // Cable duct from the console to the machine.
  b.box('alu', [x, (y + 0.25 + BELT.y - 0.42) / 2, 0.02], [0.1, BELT.y - 0.42 - y - 0.25, 0.04], { bevel: 0.012 });
  // A mat for tired feet.
  b.box('rubber', [x, y - 0.78, 0.006], [1.2, 0.72, 0.012], { bevel: 0.005 });
}

function bench(b: Builder) {
  const x = 0.72, y = Y1 - 0.34, w = 2.7, d = 0.62, top = 0.9;
  b.box('oak', [x, y, top - 0.02], [w, d, 0.04], { bevel: 0.006 });
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.box('anthracite', [x + s * (w / 2 - 0.06), y + e * (d / 2 - 0.06), (top - 0.04) / 2], [0.05, 0.05, top - 0.04], { bevel: 0.004 });
  b.box('anthracite', [x, y, 0.22], [w - 0.17, d - 0.17, 0.025], { bevel: 0.003 });
  b.solid([x, y, top / 2], [w, d, top]);
  for (const [k, px] of [-0.35, 0.18, 0.75, 1.42].entries()) parcel(b, [px, y, 0.233], [0.42 - (k % 2) * 0.08, 0.34, 0.24 + (k % 3) * 0.06], 0.06 * (k - 1.5), { card: k === 2 ? 'boxWhite' : 'cardboard', tape: (['boxTape', 'tapeBlue', 'boxTape', 'tapeRed'] as const)[k] });
  // Scale with a parcel on it.
  b.box('anthracite', [-0.12, y, top + 0.025], [0.42, 0.36, 0.05], { bevel: 0.008 });
  b.box('steel', [-0.12, y, top + 0.056], [0.4, 0.34, 0.01], { bevel: 0.003 });
  b.box('plastic', [-0.12, y - 0.215, top + 0.035], [0.2, 0.06, 0.05], { bevel: 0.008, rot: [0.5, 0, 0] });
  parcel(b, [-0.12, y, top + 0.0615], [0.32, 0.24, 0.2], 0.12, { tape: 'tapeRed' });
  // Label printer with a strip of labels.
  b.box('plastic', [0.62, y + 0.03, top + 0.09], [0.24, 0.27, 0.18], { bevel: 0.02 });
  b.box('anthracite', [0.62, y - 0.107, top + 0.07], [0.16, 0.006, 0.012], { bevel: 0 });
  b.box('paper', [0.62, y - 0.155, top + 0.045], [0.11, 0.11, 0.0012], { bevel: 0, rot: [0.5, 0, 0] });
  b.box('led', [0.7, y - 0.106, top + 0.14], [0.012, 0.004, 0.006], { bevel: 0 });
  // Tape on its dispenser, and a cutter.
  b.box('anthracite', [1.02, y - 0.04, top + 0.02], [0.09, 0.2, 0.04], { bevel: 0.008 });
  b.cyl('tapeBlue', [1.02, y, top + 0.075], 0.052, 0.05, { segs: 32, rot: [0, Math.PI / 2, 0] });
  b.cyl('anthracite', [1.02, y, top + 0.075], 0.036, 0.054, { segs: 24, rot: [0, Math.PI / 2, 0] });
  b.box('guardYellow', [1.27, y - 0.12, top + 0.009], [0.15, 0.03, 0.018], { bevel: 0.005, rot: [0, 0, 0.5] });
  for (const [k, m] of (['tapeRed', 'tapeBlue', 'tapeRed'] as const).entries()) { b.cyl(m, [1.56 + (k % 2) * 0.02, y + 0.08, top + 0.0255 + k * 0.0505], 0.056, 0.05, { segs: 32 }); b.cyl('cardboard', [1.56 + (k % 2) * 0.02, y + 0.08, top + 0.0255 + k * 0.0505], 0.04, 0.0506, { segs: 24 }); }
  // The two words that count here.
  for (const [k, id] of ['posterFragile', 'posterSturdy'].entries()) { b.box('alu', [-0.02 + k * 0.78, Y1 - 0.008, 1.78], [0.6, 0.016, 0.8], { bevel: 0.002 }); b.label(id, [-0.02 + k * 0.78, Y1 - 0.0168, 1.78], [0.57, 0.77]); }
  b.anchor('posters', [0.37, Y1 - 0.02, 1.78]);
  // Wall clock.
  b.cyl('anthracite', [2.35, Y1 - 0.02, 2.2], 0.16, 0.04, { segs: 48, rot: [Math.PI / 2, 0, 0] });
  b.cyl('plasticWhite', [2.35, Y1 - 0.0405, 2.2], 0.147, 0.002, { segs: 48, rot: [Math.PI / 2, 0, 0] });
  for (let k = 0; k < 12; k++) b.box('plastic', [2.35 + 0.125 * Math.sin((k * Math.PI) / 6), Y1 - 0.0422, 2.2 + 0.125 * Math.cos((k * Math.PI) / 6)], [0.006, 0.002, k % 3 ? 0.014 : 0.028], { bevel: 0, rot: [0, (k * Math.PI) / 6, 0] });
  for (const [a, r] of [[5.7, 0.07], [0.2, 0.105]]) b.box('plastic', [2.35 + (r / 2) * Math.sin(a), Y1 - 0.044, 2.2 + (r / 2) * Math.cos(a)], [0.009, 0.002, r], { bevel: 0, rot: [0, a, 0] });
}

function overhead(b: Builder) {
  // Long lamps over the belt and over the way.
  for (const x of [0.4, 2.2, 4]) lamp(b, x, BELT.y - 0.45, 1.3, 0);
  for (const x of [0.6, 2.6, 4.6]) lamp(b, x, Y0 + 1.15, 1.3, 0);
  for (const y of [Y0 + 1.4, Y0 + 4.3]) lamp(b, 6.3, y, 1.3, Math.PI / 2);
  // Air duct along the north wall, with its hangers.
  b.cyl('binMetal', [2.4, Y1 - 0.3, H - 0.3], 0.17, 6.36, { segs: 36, rot: [0, Math.PI / 2, 0] });
  for (let k = 0; k < 6; k++) {
    const x = -0.6 + k * 1.2;
    b.cyl('binMetal', [x, Y1 - 0.3, H - 0.3], 0.18, 0.025, { segs: 36, rot: [0, Math.PI / 2, 0] });
    if (k % 2) for (const s of [-1, 1]) b.cyl('alu', [x + 0.2, Y1 - 0.3 + s * 0.175, H - 0.15], 0.004, 0.3, { segs: 8 });
  }
  // Cable tray from the wall to the tunnel, and the pipe that drops from it.
  const ty = BELT.y + 0.24, cx = (TUNNEL.x0 + TUNNEL.x1) / 2, len = cx - X0;
  for (const s of [-1, 1]) b.box('alu', [X0 + len / 2, ty + s * 0.1, H - 0.28], [len, 0.006, 0.05], { bevel: 0 });
  for (let k = 0; k < 11; k++) b.box('alu', [X0 + 0.12 + k * 0.25, ty, H - 0.302], [0.025, 0.2, 0.004], { bevel: 0 });
  for (const [k, m] of (['cable', 'rubber', 'notebook', 'cable'] as const).entries()) b.cyl(m, [X0 + len / 2, ty - 0.06 + k * 0.04, H - 0.288], 0.011, len, { segs: 8, rot: [0, Math.PI / 2, 0] });
  for (const x of [X0 + 0.5, X0 + 1.9]) for (const s of [-1, 1]) b.cyl('alu', [x, ty + s * 0.1, H - 0.14], 0.004, 0.28, { segs: 8 });
  const roof = BELT.z + TUNNEL.h + 0.06;
  b.cyl('alu', [cx, ty, (H - 0.3 + roof) / 2], 0.022, H - 0.3 - roof, { segs: 18 });
  b.cyl('anthracite', [cx, ty, roof + 0.02], 0.034, 0.04, { segs: 20 });
}
function lamp(b: Builder, x: number, y: number, length: number, yaw: number) {
  b.in([x, y, H], yaw, () => {
    b.box('alu', [0, 0, -0.16], [length, 0.15, 0.05], { bevel: 0.006 });
    b.plane('panel', [0, 0, -0.1862], [length - 0.05, 0.11], true);
    for (const s of [-1, 1]) b.cyl('alu', [s * (length / 2 - 0.2), 0, -0.068], 0.003, 0.136, { segs: 6 });
  });
}
