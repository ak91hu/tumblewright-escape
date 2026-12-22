import * as THREE from 'three';
import { rng, type Builder, type V3 } from './builder.ts';
import { tube } from './ruin.ts';
import { binder, cable, ceiling, glazing, print, pull } from './fittings.ts';
import { chair, headphones, keyboard, monitor, mouse, mug, plant } from './props.ts';

/** Room 4, the office of the director. It lies behind the north wall of the sorting room; same coordinates as the office. */
export const SUITE = { x0: -0.8, x1: 7.2, y0: 21.4, y1: 28.4, h: 3 };
export const SUITE_DOOR = { x: 6.35, y: SUITE.y0 - 0.1, w: 0.95, h: 2.1 };
export const SUITE_VOLUME = { min: [SUITE.x0, SUITE.y0, 0] as V3, max: [SUITE.x1, SUITE.y1, SUITE.h] as V3, res: [26, 23, 10] as V3 };
/** Centre of the desk; the screen stands on its northern half and looks at the seat in the south. */
export const DIRECTOR = { x: 3.2, y: SUITE.y0 + 3.7, monitorY: SUITE.y0 + 3.95 };
/** The big screen on the north wall, and the safe next to it. */
export const BOARD = { x: 3.2, y: SUITE.y1 - 0.07, z: 1.68, w: 2.66, h: 1.5 };
export const SAFE = { x: 5.72, y: SUITE.y1, z: 1.36, w: 0.46, h: 0.46, d: 0.2 };
/** The walls reach a little above the ceiling, so that no crack shows the sky. */
const PI = Math.PI, { x0: X0, x1: X1, y0: Y0, y1: Y1, h: H } = SUITE, TOP = SUITE.h + 0.06;
const SIDEBOARD = { x: 3.2, y: Y1 - 0.27, w: 3.1, h: 0.62 }, TABLE = { x: 5.62, y: Y0 + 5, r: 0.62 }, NOTES = { x: X0 + 0.034, y: Y0 + 4.4, z: 1.55, w: 2.4, h: 1.25 };

export function buildSuite(b: Builder) {
  shell(b);
  northWall(b);
  westWall(b);
  southWall(b);
  directorsDesk(b);
  windowCorner(b);
}

function shell(b: Builder) {
  const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2, w = X1 - X0, d = Y1 - Y0;
  b.plane('parquet', [cx, cy, 0], [w, d]);
  b.solid([cx, cy, -0.1], [w + 0.4, d + 0.4, 0.2]);
  ceiling(b, [X0 - 0.03, X1 + 0.03, Y0 - 0.03, Y1 + 0.03], H, [0.5, Y0 + 1.2]);
  // Above the ceiling the bake sees a closed roof: the sky must not light the tops of the walls.
  if (b.baking) b.box('anthracite', [cx, cy, TOP + 0.05], [w + 0.6, d + 0.6, 0.1], { bevel: 0 });
  for (const x of [0.8, 3.2, 5.6]) for (const y of [Y0 + 1.8, Y0 + 4.8]) b.plane('panel', [x, y, H - 0.004], [0.6, 1.2], true);
  for (const x of [0.4, 3.2, 6]) { b.cyl('downlight', [x, Y1 - 0.8, H - 0.003], 0.08, 0.004); b.lathe('alu', [x, Y1 - 0.8, H - 0.008], [[0.08, 0.008], [0.082, 0], [0.098, 0.002], [0.1, 0.008]], 32); }
  // The window front goes on from the sorting room.
  for (let i = 0; i <= 5; i++) b.box('anthracite', [X1, Math.min(Y1 - 0.03, Y0 + 0.04 + i * 1.4), H / 2], [0.14, 0.06, H], { bevel: 0.003 });
  glazing(b, X1, [0, 1, 2, 3, 4, 5].map((i) => Math.min(Y1 - 0.03, Y0 + 0.04 + i * 1.4)), H);
  b.box('anthracite', [X1, cy, 0.05], [0.16, d, 0.1], { bevel: 0.003 });
  b.box('anthracite', [X1, cy, H - 0.05], [0.16, d, 0.1], { bevel: 0.003 });
  b.box('anthracite', [X1 - 0.25, cy + 0.6, 0.06], [0.3, d - 1.4, 0.12], { bevel: 0.01 });
  b.wall('glass', [X1, cy, H / 2], [d, H], -Math.PI / 2);
  b.solid([X1 + 0.05, cy, H / 2], [0.3, d, H]);
  // A rug under the desk.
  b.box('fabricBlue', [DIRECTOR.x, DIRECTOR.y - 0.35, 0.006], [3.9, 2.9, 0.012], { bevel: 0.004 });
  for (const s of [-1, 1]) b.box('felt', [DIRECTOR.x + s * 1.9, DIRECTOR.y - 0.35, 0.0065], [0.1, 2.9, 0.013], { bevel: 0.004 });
  // Sewn edge all around.
  for (const s of [-1, 1]) { b.box('fabric', [DIRECTOR.x + s * 1.951, DIRECTOR.y - 0.35, 0.007], [0.018, 2.92, 0.014], { bevel: 0.005 }); b.box('fabric', [DIRECTOR.x, DIRECTOR.y - 0.35 + s * 1.451, 0.007], [3.92, 0.018, 0.014], { bevel: 0.005 }); }
}

/** Six paper trays on the sideboard, one for each of the documents. */
const TRAYS: [number, number][] = Array.from({ length: 6 }, (_, k) => [SIDEBOARD.x + (k - 2.5) * 0.46, SIDEBOARD.y - 0.02]);

function northWall(b: Builder) {
  const cx = (X0 + X1) / 2, w = X1 - X0;
  // The safe sits in a niche.
  const { x: sx, z: sz, w: sw, h: sh, d: sd } = SAFE, l = sx - sw / 2, r = sx + sw / 2;
  b.box('accent', [(X0 + l) / 2, Y1 + 0.1, TOP / 2], [l - X0, 0.2, TOP], { bevel: 0 });
  b.box('accent', [(r + X1) / 2, Y1 + 0.1, TOP / 2], [X1 - r, 0.2, TOP], { bevel: 0 });
  b.box('accent', [sx, Y1 + 0.1, (sz - sh / 2) / 2], [sw, 0.2, sz - sh / 2], { bevel: 0 });
  b.box('accent', [sx, Y1 + 0.1, (sz + sh / 2 + TOP) / 2], [sw, 0.2, TOP - sz - sh / 2], { bevel: 0 });
  b.solid([cx, Y1 + 0.1, H / 2], [w, 0.2, H]);
  b.box('anthracite', [cx, Y1 - 0.006, 0.04], [w, 0.012, 0.08], { bevel: 0.002 });
  for (const s of [-1, 1]) { b.box('steel', [sx + s * (sw / 2 - 0.006), Y1 + sd / 2, sz], [0.012, sd, sh], { bevel: 0 }); b.box('steel', [sx, Y1 + sd / 2, sz + s * (sh / 2 - 0.006)], [sw - 0.024, sd, 0.012], { bevel: 0 }); }
  b.box('felt2', [sx, Y1 + sd - 0.01, sz], [sw - 0.024, 0.02, sh - 0.024], { bevel: 0 });
  b.box('steel', [sx, Y1 + 0.09, sz - 0.03], [sw - 0.03, 0.16, 0.01], { bevel: 0.002 });
  b.box('notebook', [sx - 0.1, Y1 + 0.1, sz - 0.2], [0.17, 0.13, 0.03], { bevel: 0.003, rot: [0, 0, 0.1] });
  // The hook that holds the key.
  b.box('brass', [sx, Y1 + 0.13, sz + 0.13], [0.045, 0.012, 0.05], { bevel: 0.003 });
  b.cyl('brass', [sx, Y1 + 0.11, sz + 0.125], 0.004, 0.04, { segs: 10, rot: [Math.PI / 2, 0, 0] });
  b.anchor('safeKey', [sx, Y1 + 0.095, sz + 0.12]);
  b.anchor('safe', [sx, Y1 - 0.03, sz]);
  // Oak slats behind the screen.
  for (let i = 0; i < 52; i++) { const x = 1.22 + i * 0.0775; b.box('oak', [x, Y1 - 0.0125, 1.55], [0.045, 0.025, 2.9], { bevel: 0.003 }); }
  b.box('plastic', [BOARD.x, Y1 - 0.048, BOARD.z], [BOARD.w + 0.05, 0.04, BOARD.h + 0.05], { bevel: 0.006 });
  b.label('board', [BOARD.x, BOARD.y, BOARD.z], [BOARD.w, BOARD.h]);
  b.anchor('board', [BOARD.x, BOARD.y, BOARD.z]);
  b.box('plastic', [BOARD.x, Y1 - 0.06, 2.64], [0.66, 0.05, 0.2], { bevel: 0.008 });
  b.label('countdown', [BOARD.x, Y1 - 0.0865, 2.64], [0.62, 0.165]);
  // Sideboard with the trays where the papers end up.
  const { x, y, w: bw, h } = SIDEBOARD;
  b.box('oak', [x, y, h - 0.0175], [bw, 0.5, 0.035], { bevel: 0.006 });
  // Doors in front of a dark carcass between two oak sides.
  b.box('anthracite', [x, y + 0.01, h / 2 + 0.02], [bw - 0.05, 0.45, h - 0.11], { bevel: 0 });
  for (const s of [-1, 1]) b.box('oak', [x + s * (bw / 2 - 0.013), y, h / 2 + 0.018], [0.022, 0.476, h - 0.108], { bevel: 0.003 });
  for (let k = 0; k < 4; k++) {
    const dx = x + (k - 1.5) * ((bw - 0.054) / 4);
    b.box('laminate', [dx, y - 0.2285, h / 2 + 0.0185], [(bw - 0.054) / 4 - 0.004, 0.019, h - 0.115], { bevel: 0.0025 });
    pull(b, [dx, y - 0.238, h - 0.1], 0.2, { m: 'anthracite', reach: 0.026 });
  }
  b.box('anthracite', [x, y, 0.035], [bw - 0.1, 0.4, 0.07]);
  b.solid([x, y, h / 2], [bw, 0.5, h]);
  for (const [tx, ty] of TRAYS) for (const s of [-1, 1]) b.box('anthracite', [tx + s * 0.122, ty, h + 0.023], [0.006, 0.31, 0.045], { bevel: 0.001 });
}

function westWall(b: Builder) {
  const cy = (Y0 + Y1) / 2, d = Y1 - Y0;
  b.box('wall', [X0 - 0.1, cy, TOP / 2], [0.2, d, TOP], { bevel: 0, solid: true });
  b.box('anthracite', [X0 + 0.006, cy, 0.04], [0.012, d, 0.08], { bevel: 0.002 });
  b.box('whiteboard', [X0 + 0.022, NOTES.y, NOTES.z], [0.02, NOTES.w, NOTES.h]);
  b.box('alu', [X0 + 0.01, NOTES.y, NOTES.z], [0.02, NOTES.w + 0.04, NOTES.h + 0.04]);
  b.label('suiteBoard', [X0 + 0.0335, NOTES.y, NOTES.z], [NOTES.w - 0.04, NOTES.h - 0.04], Math.PI / 2);
  // Shelf of binders; on every board the last one leans against its row.
  b.in([X0 + 0.19, Y0 + 1.7, 0], Math.PI / 2, () => {
    for (const s of [-1, 1]) b.box('oak', [s * 0.885, 0, 1], [0.03, 0.34, 2]);
    b.box('oak', [0, 0.16, 1], [1.74, 0.015, 2], { bevel: 0 });
    for (let k = 0; k < 6; k++) b.box('oak', [0, -0.01, 0.05 + k * 0.385], [1.74, 0.32, 0.025]);
    for (let k = 0; k < 5; k++) {
      let x = -0.83;
      const z = 0.0635 + k * 0.385, end = b.uniform(-0.25, 0.4), lean = 0.3, across = Math.cos(lean), up = Math.sin(lean);
      while (x < end) {
        const m = b.pick(['bookA', 'bookB', 'notebook', 'binMetal'] as const);
        // Nobody has pushed them all the way in.
        b.in([x + 0.034, 0.006 * Math.sin(x * 91 + k), z], 0, () => binder(b, m, [0.066, 0.28, 0.31]));
        x += 0.0675;
      }
      const last = b.pick(['bookB', 'bookC', 'notebook'] as const);
      b.pose([x + 0.033 * across + 0.155 * up + 0.003, 0, z + 0.155 * across + 0.033 * up], [0, -lean, 0], () => b.in([0, 0, -0.155], 0, () => binder(b, last, [0.066, 0.28, 0.31])));
      if (k % 2) for (let i = 0; i < 4; i++) b.box('paper', [0.74 + 0.004 * Math.sin(i * 3 + k), 0.004 * Math.sin(i * 5), z + 0.0075 + i * 0.015], [0.21, 0.27, 0.0144], { bevel: 0.001, rot: [0, 0, 0.03 * Math.sin(i * 7 + k)] });
    }
    b.solid([0, 0, 1], [1.8, 0.36, 2]);
  });
}

function southWall(b: Builder) {
  const { x, w, h } = SUITE_DOOR, l = x - w / 2, r = x + w / 2, y = Y0 + 0.02;
  b.box('wall', [(X0 + l) / 2, y, TOP / 2], [l - X0, 0.04, TOP], { bevel: 0, solid: true });
  b.box('wall', [(r + X1) / 2, y, TOP / 2], [X1 - r, 0.04, TOP], { bevel: 0, solid: true });
  b.box('wall', [x, y, (h + TOP) / 2], [w, 0.04, TOP - h], { bevel: 0 });
  b.box('anthracite', [(X0 + l) / 2, Y0 + 0.046, 0.04], [l - X0, 0.012, 0.08], { bevel: 0.002 });
  for (const s of [-1, 1]) b.box('oak', [x + s * (w / 2 + 0.035), Y0 + 0.046, h / 2 + 0.03], [0.07, 0.014, h + 0.06], { bevel: 0.003 });
  b.box('oak', [x, Y0 + 0.046, h + 0.035], [w, 0.014, 0.07], { bevel: 0.003 });
  b.box('plasticWhite', [x - 0.72, Y0 + 0.046, 1.1], [0.085, 0.012, 0.085], { bevel: 0.003 });
  // Closed for the light of the bake, like the door itself.
  if (b.baking) b.box('door', [x, Y0 + 0.01, h / 2], [w, 0.02, h], { bevel: 0 });
  // Filing cabinets; somebody has searched them in a hurry.
  for (let k = 0; k < 5; k++) {
    const cx = 0.1 + k * 0.5, cy = Y0 + 0.35;
    b.box('cabinetGrey', [cx, cy, 0.66], [0.48, 0.58, 1.3], { bevel: 0.005 });
    for (let j = 0; j < 4; j++) {
      const z = 0.19 + j * 0.315, out = (k * 3 + j * 5) % 7 === 0 ? 0.3 : (k + j * 2) % 5 === 0 ? 0.12 : 0;
      b.box('anthracite', [cx, cy + 0.2905, z], [0.464, 0.001, 0.309], { bevel: 0 });
      b.box('cabinetGrey', [cx, cy + 0.301 + out, z], [0.456, 0.018, 0.303], { bevel: 0.0035 });
      b.in([cx, cy + 0.31 + out, z], Math.PI, () => {
        pull(b, [0, 0, 0.075], 0.13, { reach: 0.026 });
        // Card in a steel frame, and the lock of the upper drawer.
        b.trim(() => { for (const s of [-1, 1]) { b.box('steel', [s * 0.0495, -0.0015, -0.03], [0.004, 0.003, 0.056], { bevel: 0.0006 }); b.box('steel', [0, -0.0015, -0.03 + s * 0.026], [0.096, 0.003, 0.004], { bevel: 0.0006 }); } });
        b.box('paper', [0, -0.0006, -0.03], [0.095, 0.001, 0.048], { bevel: 0 });
        print(b, [[-0.036, -0.022, 0.05, 0.005], [-0.036, -0.035, 0.034, 0.004]], -0.0014);
        b.cyl(j === 3 ? 'steel' : 'cabinetGrey', [0.19, -0.0008, 0.11], 0.009, 0.003, { segs: 16, rot: [Math.PI / 2, 0, 0] });
      });
      if (out < 0.2) continue;
      for (const s of [-1, 1]) b.box('cabinetGrey', [cx + s * 0.212, cy + 0.29 + out / 2, z - 0.02], [0.008, out, 0.2], { bevel: 0 });
      b.box('cabinetGrey', [cx, cy + 0.29 + out / 2, z - 0.125], [0.424, out, 0.008], { bevel: 0 });
      for (let i = 0; i < 6; i++) b.box(i % 3 ? 'cardboard' : 'noteYellow', [cx, cy + 0.32 + i * 0.042, z - 0.003 + (i % 2) * 0.012], [0.39, 0.006, 0.22], { bevel: 0, rot: [0.15, 0, 0] });
    }
    b.solid([cx, cy + 0.05, 0.66], [0.48, 0.68, 1.3]);
  }
  plant(b, 3.15, Y0 + 0.4, 0, { h: 1, s: 1.1 });
  // Coat stand with the good jacket.
  b.cyl('anthracite', [5.3, Y0 + 0.36, 0.9], 0.018, 1.8, { segs: 14 });
  b.cyl('anthracite', [5.3, Y0 + 0.36, 0.012], 0.19, 0.024);
  for (let k = 0; k < 3; k++) b.box('anthracite', [5.3 + 0.06 * Math.cos(k * 2.1), Y0 + 0.36 + 0.06 * Math.sin(k * 2.1), 1.72], [0.12, 0.014, 0.014], { rot: [0, -0.45, k * 2.1] });
  b.lathe('fabricBlue', [5.3, Y0 + 0.36, 0.96], [[0.1, 0], [0.135, 0.03], [0.125, 0.3], [0.14, 0.52], [0.16, 0.62], [0.1, 0.7], [0.03, 0.73]], 18);
  for (const s of [-1, 1]) b.cyl('fabricBlue', [5.3 + s * 0.165, Y0 + 0.36, 1.3], 0.042, 0.56, { r2: 0.058, segs: 14, rot: [0, s * -0.09, 0] });
  b.solid([5.3, Y0 + 0.36, 0.9], [0.3, 0.3, 1.8]);
}

/** Paper that somebody has crumpled into a ball. */
function crumpled(b: Builder, at: V3, r: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(r, b.detail ? 1 : 2), p = g.attributes.position;
  // The same lump at every level of detail: the shape follows from the direction.
  const dent = (x: number, y: number, z: number) => 0.9 + 0.12 * Math.sin(x * 190 + seed) * Math.cos(y * 170 - seed * 2) + 0.07 * Math.sin(z * 310 + seed * 3);
  for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], k = dent(x, y, z); p.setXYZ(i, x * k, y * k, z * k); }
  g.computeVertexNormals();
  g.setIndex([...Array(p.count).keys()]);
  b.add('paper', g, at);
}

function directorsDesk(b: Builder) {
  const { x, y, monitorY } = DIRECTOR, top = 0.748;
  b.item('desk', () => {
    b.box('oak', [x, y, 0.725], [2.5, 0.98, 0.046], { bevel: 0.006 });
    for (const s of [-1, 1]) {
      b.box('anthracite', [x + s * 1.02, y, 0.35], [0.385, 0.82, 0.67], { bevel: 0.002 });
      // A frame of boards around three drawers; one of them was not pushed home.
      for (const e of [-1, 1]) b.box('anthracite', [x + s * 1.02 + e * 0.2015, y - 0.005, 0.35], [0.018, 0.872, 0.69], { bevel: 0.0025 });
      b.box('anthracite', [x + s * 1.02, y - 0.43, 0.026], [0.384, 0.018, 0.05], { bevel: 0.001 });
      for (let k = 0; k < 3; k++) {
        const out = s > 0 && k === 1 ? 0.045 : 0, z = 0.158 + k * 0.2125, front = y - 0.4295 - out;
        b.box('laminate', [x + s * 1.02, front, z], [0.379, 0.018, 0.2085], { bevel: 0.0025 });
        pull(b, [x + s * 1.02, front - 0.009, z + 0.055], 0.16, { reach: 0.028 });
        b.trim(() => {
          for (const e of [-1, 1]) b.box('steel', [x + s * 1.02 + e * 0.181, front + 0.04, z - 0.05], [0.006, 0.07, 0.03], { bevel: 0 });
          b.box('cabinetGrey', [x + s * 1.02, front + 0.035, z - 0.08], [0.35, 0.055, 0.004], { bevel: 0 });
        });
      }
    }
    b.box('anthracite', [x, y + 0.4, 0.46], [1.62, 0.02, 0.44], { bevel: 0.002 });
    b.solid([x, y, 0.4], [2.5, 0.98, 0.8]);
  });
  monitor(b, x, monitorY, -1, 'briefing');
  b.anchor('briefing', [x, monitorY, 1.06]);
  keyboard(b, x - 0.02, y - 0.2, 0.02);
  mouse(b, x + 0.33, y - 0.2, top, 0.12);
  mug(b, x + 0.5, y + 0.02, top, 'ceramic', 0.4);
  mug(b, x - 0.62, y + 0.3, top, 'ceramicBlue', 2.1);
  mug(b, x + 0.6, y + 0.33, top, 'ceramic', 3.6, false);
  // Desk lamp.
  b.cyl('anthracite', [x - 1.06, y + 0.3, top + 0.012], 0.085, 0.024, { segs: 32 });
  b.cyl('anthracite', [x - 1.06, y + 0.3, top + 0.2], 0.009, 0.36, { segs: 10 });
  b.box('anthracite', [x - 0.93, y + 0.3, top + 0.39], [0.28, 0.014, 0.014], { rot: [0, 0.06, 0] });
  for (const [lx, lz] of [[x - 1.06, 0.38], [x - 0.8, 0.386]]) b.cyl('steel', [lx, y + 0.3, top + lz], 0.012, 0.03, { segs: 18, rot: [Math.PI / 2, 0, 0] });
  cable(b, [[x - 1.13, y + 0.32, top + 0.008], [x - 1.17, y + 0.36, top + 0.004], [x - 1.15, y + 0.44, top + 0.004], [x - 1.14, y + 0.489, top + 0.001], [x - 1.14, y + 0.497, top - 0.1], [x - 1.12, y + 0.47, 0.3]], 0.003);
  b.lathe('anthracite', [x - 0.8, y + 0.3, top + 0.305], [[0.085, 0], [0.083, -0.002], [0.034, 0.06], [0, 0.064], [0, 0.072], [0.037, 0.068], [0.085, 0.004]], 32);
  b.cyl('downlight', [x - 0.8, y + 0.3, top + 0.35], 0.028, 0.012, { segs: 16 });
  // The phone of the board line.
  b.in([x - 0.98, y - 0.12, 0], -0.25, () => {
    b.box('plastic', [0, 0, top + 0.02], [0.19, 0.2, 0.04], { bevel: 0.012 });
    b.box('plastic', [-0.065, 0, top + 0.053], [0.05, 0.2, 0.033], { bevel: 0.014 });
    b.label('boardPhone', [0.035, 0, top + 0.0406], [0.1, 0.13], 0, 0, true);
    for (const s of [-1, 1]) b.box('plastic', [-0.065, s * 0.078, top + 0.052], [0.056, 0.046, 0.042], { round: 0.012 });
    // The cord coils from the handset back to the base.
    const turns = 19, n = b.detail ? 14 : turns * 9;
    cord(b, Array.from({ length: n + 1 }, (_, i): V3 => { const t = i / n, a = t * turns * Math.PI * 2, c = b.detail ? 0 : 0.0062, q = -0.105 - 0.035 * Math.sin(t * Math.PI); return [-0.065 + 0.1 * t + 0.02 * Math.sin(t * 7) + c * Math.cos(a) * 0.4, q + c * Math.cos(a), top + 0.0085 + c * Math.sin(a)]; }));
  });
  b.anchor('boardPhone', [x - 0.98, y - 0.12, top + 0.05]);
  // Binders and folders that lie about.
  b.pose([x + 0.98, y + 0.2, top + 0.034], [0, 0, 0.35], () => b.pose([-0.155, 0, 0], [0, PI / 2, 0], () => binder(b, 'bookA', [0.066, 0.28, 0.31])));
  b.pose([x + 0.96, y + 0.22, top + 0.0985], [0, 0, -0.14], () => b.pose([-0.155, 0, 0], [0, PI / 2, 0], () => binder(b, 'notebook', [0.062, 0.28, 0.31])));
  // A folder whose papers have slipped out of line.
  b.pose([x + 1, y - 0.25, top], [0, 0, -0.3], () => {
    b.box('noteBlue', [0, 0, 0.001], [0.24, 0.33, 0.0008], { bevel: 0 });
    for (let k = 0; k < 5; k++) b.box('paper', [0.006 + 0.005 * Math.sin(k * 4), 0.006 * Math.cos(k * 3), 0.0021 + k * 0.0009], [0.21, 0.297, 0.0007], { bevel: 0, rot: [0, 0, 0.035 * Math.sin(k * 2.3)] });
    b.box('noteBlue', [0.002, 0, 0.0085], [0.24, 0.33, 0.0008], { bevel: 0, rot: [0, -0.02, 0] });
  });
  headphones(b, x - 0.62, y - 0.12, 2.2);
  // The basket that nobody hits.
  b.lathe('binMetal', [1.45, Y0 + 2.75, 0], [[0, 0.016], [0.12, 0.012], [0.145, 0.332], [0.142, 0.332], [0.118, 0.024], [0, 0.024]]);
  b.solid([1.45, Y0 + 2.75, 0.16], [0.26, 0.26, 0.32]);
  const balls: V3[] = [[1.43, 2.74, 0.3], [1.5, 2.79, 0.34], [1.22, 2.54, 0.048], [1.28, 3.04, 0.048], [1.7, 2.48, 0.048], [0.92, 2.7, 0.037], [2.2, 1.9, 0.037], [4.8, 2.1, 0.048], [0.6, 3.55, 0.037]];
  for (const [i, [bx, by, bz]] of balls.entries()) crumpled(b, [bx, Y0 + by, bz], 0.036 + (i % 3) * 0.004, i + 5);
}
/** Thin cord through every one of the points. */
const cord = (b: Builder, pts: V3[]) => b.trim(() => tube(b, 'cable', pts, 0.0019, b.detail ? 3 : 5));
/** A separate object: the camera replaces it when the player sits down. */
export const buildDirectorChair = (b: Builder) => b.in([0, 0, 0.0125], 0, () => chair(b, DIRECTOR.x - 0.16, DIRECTOR.y - 1.02, 0.3, { solid: false, scale: 1.04 }));

function windowCorner(b: Builder) {
  const { x, y, r } = TABLE;
  b.cyl('oak', [x, y, 0.735], r, 0.03, { segs: 64 });
  b.cyl('anthracite', [x, y, 0.37], 0.04, 0.7, { segs: 20 });
  b.cyl('anthracite', [x, y, 0.012], 0.32, 0.024, { segs: 48 });
  b.solid([x, y, 0.4], [r * 1.7, r * 1.7, 0.8]);
  for (const [a, turn] of [[0.72, 0.1], [2.4, -0.35], [5.2, 0.3]]) chair(b, x + Math.cos(a) * 1.02, y + Math.sin(a) * 1.02, a + Math.PI / 2 + turn, { fabric: 'fabricBlue', arms: false });
  mug(b, x - 0.2, y + 0.25, 0.75, 'ceramicBlue', 1.2);
  // Boxes from the archive; one has burst.
  for (const [k, [bx, by, yaw]] of ([[0.05, Y1 - 0.5, 0.1], [0.66, Y1 - 0.44, -0.12]] as V3[]).entries()) b.in([bx, by, 0], yaw, () => {
    b.box('cardboard', [0, 0, 0.15], [0.42, 0.34, 0.3], { bevel: 0.004 });
    b.box('cardboard', [0, 0, 0.318], [0.436, 0.356, 0.036], { bevel: 0.004 });
    b.box('anthracite', [0, -0.1705, 0.2], [0.1, 0.002, 0.03], { bevel: 0 });
    if (!k) { b.box('cardboard', [0.02, 0, 0.487], [0.42, 0.34, 0.3], { bevel: 0.004, rot: [0, 0, 0.16] }); b.box('paper', [0.02, 0, 0.64], [0.36, 0.28, 0.012], { bevel: 0, rot: [0, 0, 0.16] }); }
    b.solid([0, 0, 0.3], [0.46, 0.38, 0.6]);
  });
  b.in([0.35, Y1 - 1.45, 0], 0.7, () => { b.box('cardboard', [0, 0, 0.171], [0.42, 0.3, 0.34], { bevel: 0.004 }); b.box('paper', [0.2105, 0, 0.16], [0.004, 0.25, 0.27], { bevel: 0 }); b.solid([0, 0, 0.17], [0.46, 0.34, 0.34]); });
  plant(b, 6.5, Y1 - 0.5, 0, { h: 0.95, s: 1.05 });
}

// ------------------------------------------------------------------ what flies
export interface Spot { at: V3; /** Euler angles in Blender axes. */ rot: V3 }
/** A sheet of paper or a sticky note: where it lies in the chaos, and where it belongs. */
export interface Loose { from: Spot; to: Spot; /** Picture in the atlas of papers; for notes the colour. */ page: number }

/** About 230 sheets over the floor, the furniture and the walls. In the end they lie in six trays and two stacks. */
export function loosePapers(): Loose[] {
  const r = rng(31), u = (a: number, c: number) => a + (c - a) * r(), out: Spot[] = [], top = SIDEBOARD.h;
  const blocked: [number, number, number, number][] = [
    [SIDEBOARD.x, SIDEBOARD.y, 1.7, 0.42], [X0 + 0.19, Y0 + 1.7, 0.36, 1.05], [1.1, Y0 + 0.5, 1.5, 0.68], [3.15, Y0 + 0.4, 0.32, 0.32], [5.3, Y0 + 0.36, 0.34, 0.34], [DIRECTOR.x + 1.02, DIRECTOR.y, 0.38, 0.6], [DIRECTOR.x - 1.02, DIRECTOR.y, 0.38, 0.6],
    [1.45, Y0 + 2.75, 0.32, 0.32], [0.35, Y1 - 0.5, 0.8, 0.42], [0.35, Y1 - 1.45, 0.42, 0.42], [TABLE.x, TABLE.y, 0.5, 0.5], [6.5, Y1 - 0.5, 0.34, 0.34],
  ];
  const free = (x: number, y: number) => x > X0 + 0.2 && x < X1 - 0.6 && y > Y0 + 0.28 && y < Y1 - 0.2 && !blocked.some(([bx, by, w, d]) => Math.abs(x - bx) < w && Math.abs(y - by) < d);
  // Floor: drifts around the desk, thinner towards the door.
  for (let n = 0; n < 150;) {
    const a = u(0, 2 * PI), d = Math.abs(u(-1, 1) + u(-1, 1)) * 2.1, [x, y] = r() < 0.62 ? [DIRECTOR.x + Math.cos(a) * d, DIRECTOR.y - 0.5 + Math.sin(a) * d] : [u(X0, X1), u(Y0, Y1)];
    if (!free(x, y)) continue;
    // Over the rug everything lies a little higher.
    const rug = Math.abs(x - DIRECTOR.x) < 2.15 && Math.abs(y - DIRECTOR.y + 0.35) < 1.65;
    out.push({ at: [x, y, (rug ? 0.0145 : 0.002) + n++ * 0.00013], rot: [u(-0.02, 0.02), u(-0.02, 0.02), u(0, 2 * PI)] });
  }
  // Desk: overlapping, around the screen and the keyboard.
  for (let n = 0; n < 30;) {
    const x = DIRECTOR.x + u(-1.12, 1.12), y = DIRECTOR.y + u(-0.4, 0.4);
    if ((Math.abs(x - DIRECTOR.x) < 0.42 && y > DIRECTOR.y - 0.36) || (Math.abs(x - DIRECTOR.x - 0.98) < 0.28 && y > DIRECTOR.y - 0.05)) continue;
    out.push({ at: [x, y, 0.7495 + n++ * 0.0003], rot: [0, 0, u(0, 2 * PI)] });
  }
  for (let n = 0; n < 12; n++) out.push({ at: [TABLE.x + u(-0.36, 0.36), TABLE.y + u(-0.36, 0.36), 0.7515 + n * 0.0005], rot: [0, 0, u(0, 2 * PI)] });
  for (let n = 0; n < 16; n++) out.push({ at: [SIDEBOARD.x + u(-1.4, 1.4), SIDEBOARD.y + u(-0.1, 0.02), top + 0.048 + n * 0.0005], rot: [0, 0, u(-0.8, 0.8)] });
  for (let n = 0; n < 9; n++) out.push({ at: [0.1 + u(0, 2), Y0 + 0.35 + u(-0.1, 0.1), 1.3125 + n * 0.0006], rot: [0, 0, u(-0.7, 0.7)] });
  // Taped to the wall and the windows, not quite straight.
  for (let n = 0; n < 7; n++) out.push({ at: [X0 + 0.003, Y0 + 2.88 + (n % 2) * 0.12, 0.75 + n * 0.25], rot: [PI / 2, u(-0.25, 0.25), PI / 2] });
  for (let n = 0; n < 6; n++) out.push({ at: [X1 - 0.012, Y0 + 2.9 + n * 0.62, u(1.15, 1.9)], rot: [PI / 2, u(-0.3, 0.3), -PI / 2] });

  const order = out.map((_, i) => i), height = Array<number>(8).fill(0);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return out.map((from, i) => {
    const pile = order[i] % 8, level = height[pile]++;
    const [x, y, z] = pile < 6 ? [...TRAYS[pile], top + 0.002] : pile === 6 ? [DIRECTOR.x - 0.62, DIRECTOR.y - 0.3, 0.75] : [TABLE.x + 0.1, TABLE.y - 0.1, 0.752];
    return { from, page: Math.floor(r() * 8), to: { at: [x, y, z + level * 0.0022], rot: [0, 0, u(-0.006, 0.006)] } };
  });
}
/** Sticky notes on every free spot; in the end they hang in three columns on the whiteboard. */
export function looseNotes(): Loose[] {
  const r = rng(77), u = (a: number, c: number) => a + (c - a) * r();
  return Array.from({ length: 54 }, (_, i): Loose => {
    const lift = i * 0.00004, from: Spot = i % 3 === 0 ? { at: [X0 + 0.0365 + lift, NOTES.y + u(-1.1, 1.1), NOTES.z + u(-0.5, 0.5)], rot: [PI / 2, u(-0.5, 0.5), PI / 2] }
      : i % 3 === 1 ? { at: [X1 - 0.012 - lift, u(Y0 + 0.5, Y1 - 0.6), u(1, 2.1)], rot: [PI / 2, u(-0.5, 0.5), -PI / 2] }
        : { at: [DIRECTOR.x + u(-1.15, 1.15), DIRECTOR.y + u(-0.45, -0.34), 0.762 + i * 0.0002], rot: [0, 0, u(0, 2 * PI)] };
    const column = Math.floor(i / 18), k = i % 18;
    return { from, page: column === 0 ? 1 : column === 1 ? 0 : 3, to: { at: [X0 + 0.0365, NOTES.y - 0.92 + column * 0.72 + (k % 5) * 0.095, NOTES.z + 0.3 - Math.floor(k / 5) * 0.1], rot: [PI / 2, 0, PI / 2] } };
  });
}
