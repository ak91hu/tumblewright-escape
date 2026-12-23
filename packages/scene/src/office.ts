import type { Builder, V3 } from './builder.ts';
import { around, binder, book, cable, ceiling, glazing, pull, screws, vent } from './fittings.ts';
import { barStool, beads, coffeeTable, doorFrame, entranceLeaves, film, glassLeaf, sofa } from './joinery.ts';
import type { MaterialName } from './palette.ts';
import { tube } from './ruin.ts';
import { FIRE_DOOR, WELL } from './stairs.ts';
import { SORTING_DOOR } from './sorting.ts';
import { AUTUMN, bottle, bunch, chair, crumpled, desk, GREEN, headphones, keyboard, laptop, monitor, mug, obstacle, plant, sideTable, tree, vase, wasteBasket } from './props.ts';

/** Room 1 and the meeting row share one floor. Blender axes: +x is the window side, +y the meeting rooms. */
export const OFFICE = { x0: -8.2, x1: 7.2, y0: -21, y1: 9, y2: 15, h: 3 };
export const TARGET = { x: 5, y: -1.9, monitorY: -1.67 };
/** South-west corner of Meeting 2 (8 x 6 m) and of the robot course inside it. */
export const MEETING = { x: -0.8, y: 9, w: 8, d: 6 };
export const COURSE = { x: MEETING.x + 1.5, y: MEETING.y + 1.25, cell: 0.5 };
export const cellCentre = (i: number, j: number): V3 => [COURSE.x + COURSE.cell * (i + 0.5), COURSE.y + COURSE.cell * (j + 0.5), 0];
export const MEETING_DOOR = { x: 0.02, y: 9, w: 0.95 };
/** The flood spread from the fire door; centre and radii of the soaked carpet. */
export const SOAKED = { centre: [FIRE_DOOR.x, FIRE_DOOR.y + 0.3] as const, radii: [9, 16] as const };
export const OFFICE_VOLUME = { min: [-8.2, -24.4, 0] as V3, max: [7.2, 15, 3] as V3, res: [44, 108, 10] as V3 };

const { x0: X0, x1: X1, y0: Y0, y1: Y1, y2: Y2, h: H } = OFFICE;
/** Rectangles [x0, x1, y0, y1] of the office floor around the stair core. */
const AROUND_WELL = [[X0, X1, Y0, WELL.y0 - 0.1], [X0, WELL.x0 - 0.1, WELL.y0 - 0.1, FIRE_DOOR.y], [WELL.x1 + 0.1, X1, WELL.y0 - 0.1, FIRE_DOOR.y], [X0, X1, FIRE_DOOR.y, Y2]];
/** A crossing of the ceiling rails; the lamps hang in the fields between them. */
const GRID: [number, number] = [0.5, 0.3];
const DECOYS: Record<string, string> = { desk_R0_0_S: 'decoy0', desk_L1_2_N: 'decoy1', desk_L2_1_S: 'decoy2' };

export function buildOffice(b: Builder) {
  shell(b);
  core(b);
  entrance(b);
  kitchen(b);
  printerCorner(b);
  booths(b);
  islands(b);
  quietZone(b);
  meetingRow(b);
  // The desk with the puzzle keeps its things, and so do the screens with notes.
  b.fixed(() => targetDesk(b));
  landing(b);
  lamps(b);
}

function shell(b: Builder) {
  const cx = (X0 + X1) / 2, w = X1 - X0;
  // Floor and ceiling leave out the stairwell, which has its own landings.
  for (const [ax, bx, ay, by] of AROUND_WELL) {
    b.plane('carpet', [(ax + bx) / 2, (ay + by) / 2, 0], [bx - ax, by - ay]);
    ceiling(b, [ax, bx, ay, by], H, GRID);
    b.solid([(ax + bx) / 2, (ay + by) / 2, -0.1], [bx - ax, by - ay, 0.2]);
  }
  b.plane('tileDark', [cx, Y0 - 1.75, 0], [w, 3.5]);
  ceiling(b, [X0, X1, Y0 - 3.5, Y0], H, [0, Y0 - 1.5]);
  b.solid([cx, Y0 - 1.75, -0.1], [w, 3.5, 0.2]);
  const cyw = (Y0 - 3.5 + Y2) / 2, lw = Y2 - Y0 + 3.5;
  b.box('wall', [X0 - 0.1, cyw, H / 2], [0.2, lw, H], { bevel: 0, solid: true });
  b.box('anthracite', [X0 + 0.006, (Y0 + Y2) / 2, 0.04], [0.012, Y2 - Y0, 0.08], { bevel: 0.002 });
  // Window front.
  for (let i = 0; i <= (Y2 - Y0) / 1.5; i++) b.box('anthracite', [X1, Y0 + i * 1.5, H / 2], [0.14, 0.06, H], { bevel: 0.003 });
  const cy = (Y0 + Y2) / 2, len = Y2 - Y0;
  glazing(b, X1, Array.from({ length: (Y2 - Y0) / 1.5 + 1 }, (_, i) => Y0 + i * 1.5), H, (i) => i % 4 === 2);
  b.box('anthracite', [X1, cy, 0.05], [0.16, len, 0.1], { bevel: 0.003 });
  b.box('anthracite', [X1, cy, H - 0.05], [0.16, len, 0.1], { bevel: 0.003 });
  b.box('anthracite', [X1 - 0.25, (Y0 + Y1) / 2, 0.06], [0.3, Y1 - Y0 - 0.1, 0.12], { bevel: 0.01 });
  b.wall('glass', [X1, cy, H / 2], [len, H], -Math.PI / 2);
  b.box('wall', [X1, Y0 - 1.8, H / 2], [0.2, 3.5, H], { bevel: 0 });
  b.solid([X1 + 0.05, cy, H / 2], [0.3, len + 8, H]);
  for (const y2 of [-3.75, 5.25]) b.box('wall', [-1.9, y2, H / 2], [0.55, 0.55, H], { bevel: 0.01, solid: true });
  // Whiteboard and kanban on the west wall.
  b.box('whiteboard', [X0 + 0.025, -6, 1.45], [0.02, 2.4, 1.2]);
  b.box('alu', [X0 + 0.012, -6, 1.45], [0.02, 2.44, 1.24]);
  b.box('alu', [X0 + 0.06, -6, 0.83], [0.08, 1, 0.012]);
  b.label('whiteboardOffice', [X0 + 0.0365, -6, 1.45], [2.36, 1.16], Math.PI / 2);
  b.box('cork', [X0 + 0.02, -1.8, 1.45], [0.025, 2.2, 1.1]);
  const notes: MaterialName[] = ['noteYellow', 'noteRed', 'noteBlue', 'noteGreen'];
  for (let j = 0; j < 26; j++)
    b.box(notes[(j * 7) % 4], [X0 + 0.0345, -2.7 + (j % 4) * 0.55 + b.uniform(-0.12, 0.12), 1.85 - Math.floor(j / 4) * 0.13 + b.uniform(-0.02, 0.02)], [0.002, 0.076, 0.076], { bevel: 0, rot: [b.uniform(-0.06, 0.06), 0, 0] });
  // Acoustic felt panels.
  for (const y2 of [-8.6, -17]) for (let k = 0; k < 3; k++) b.box(k % 2 ? 'felt2' : 'felt', [X0 + 0.025, y2 + (k - 1) * 0.62, 2.35], [0.05, 0.6, 0.9], { bevel: 0.01 });
}

/** Outer faces of the stair core; its inside is the stage "stairs". */
function core(b: Builder) {
  const { x0, x1, y0, y1 } = WELL, cy = (y0 + y1) / 2, w = x1 - x0, { x, w: dw, h } = FIRE_DOOR, n = FIRE_DOOR.y - 0.05;
  for (const s of [-1, 1]) b.box('wall', [(x0 + x1) / 2 + s * (w / 2 + 0.15), cy, H / 2], [0.1, y1 - y0 + 0.4, H], { bevel: 0, solid: true });
  b.box('wall', [(x0 + x1) / 2, y0 - 0.15, H / 2], [w + 0.2, 0.1, H], { bevel: 0, solid: true });
  const l = x - dw / 2, r = x + dw / 2;
  b.box('wall', [(x0 - 0.1 + l) / 2, n, H / 2], [l - x0 + 0.1, 0.1, H], { bevel: 0, solid: true });
  b.box('wall', [(r + x1 + 0.1) / 2, n, H / 2], [x1 + 0.1 - r, 0.1, H], { bevel: 0, solid: true });
  b.box('wall', [x, n, (h + H) / 2], [dw, 0.1, H - h], { bevel: 0 });
  for (const s of [-1, 1]) b.box('anthracite', [(x0 + x1) / 2 + s * (w / 2 + 0.206), cy, 0.04], [0.012, y1 - y0 + 0.4, 0.08], { bevel: 0.002 });
  b.box('exitGreen', [x, FIRE_DOOR.y + 0.03, 2.42], [0.42, 0.05, 0.17]);
  b.label('exit', [x, FIRE_DOOR.y + 0.0565, 2.42], [0.42, 0.17], Math.PI);
  b.label('floorPlan', [x + 1.25, FIRE_DOOR.y + 0.012, 1.55], [0.42, 0.3], Math.PI);
  b.box('alu', [x + 1.25, FIRE_DOOR.y + 0.005, 1.55], [0.45, 0.01, 0.33], { bevel: 0.002 });
  // Light switches and an electrical cabinet on the window side of the core.
  b.box('plasticWhite', [x - 0.85, FIRE_DOOR.y + 0.006, 1.1], [0.16, 0.012, 0.085], { bevel: 0.003 });
  for (const s of [-1, 1]) b.box('plasticWhite', [x - 0.85 + s * 0.035, FIRE_DOOR.y + 0.014, 1.1], [0.055, 0.008, 0.06], { bevel: 0.002, rot: [0.08, 0, 0] });
  b.box('cabinetGrey', [x1 + 0.295, -15.2, 1.35], [0.15, 0.6, 0.9], { bevel: 0.004 });
  b.box('cabinetGrey', [x1 + 0.3755, -15.2, 1.35], [0.009, 0.586, 0.886], { bevel: 0.003 });
  b.in([x1 + 0.38, -15.2, 1.35], Math.PI / 2, () => { screws(b, around(0.586, 0.886, 0.02, 1)); vent(b, 'cabinetGrey', [0, 0, -0.32], 0.3, 6); });
  b.box('anthracite', [x1 + 0.385, -14.98, 1.35], [0.012, 0.03, 0.1], { bevel: 0.003 });
  b.label('hazard', [x1 + 0.3812, -15.25, 1.55], [0.13, 0.115], -Math.PI / 2 + Math.PI);
  b.in([x, FIRE_DOOR.y, 0], Math.PI, () => doorFrame(b, 0, 0, dw, h));
  b.anchor('fireDoor', [x, FIRE_DOOR.y + 0.1, 1.2]);
  // Security cameras watch the door and the entrance.
  for (const [cx, cyy, yaw] of [[x - 1.5, FIRE_DOOR.y + 0.09, 0], [6.9, Y0 + 0.15, 0.6]] as const) b.in([cx, cyy, 2.72], yaw, () => {
    b.box('plasticWhite', [0, -0.04, 0.05], [0.06, 0.08, 0.06], { bevel: 0.006 });
    b.cyl('plasticWhite', [0, 0.07, 0], 0.035, 0.16, { segs: 20, rot: [Math.PI / 2 - 0.35, 0, 0] });
    b.cyl('screenOff', [0, 0.15, -0.028], 0.026, 0.01, { segs: 20, rot: [Math.PI / 2 - 0.35, 0, 0] });
  });
}

function entrance(b: Builder) {
  const cx = (X0 + X1) / 2;
  for (let i = 0; i <= 10; i++) b.box('alu', [X0 + (i * (X1 - X0)) / 10, Y0, H / 2], [0.05, 0.08, H], { bevel: 0.003 });
  b.box('alu', [cx, Y0, H - 0.06], [X1 - X0, 0.1, 0.12], { bevel: 0.003 });
  b.box('alu', [cx, Y0, 0.03], [X1 - X0, 0.07, 0.06], { bevel: 0.003 });
  b.wall('glass', [cx, Y0, H / 2], [X1 - X0, H]);
  b.solid([cx, Y0, H / 2], [X1 - X0, 0.2, H]);
  b.in([0.27, Y0, 0], 0, () => entranceLeaves(b, 1.49, 2.3));
  const posts = Array.from({ length: 11 }, (_, i) => X0 + (i * (X1 - X0)) / 10);
  beads(b, posts, Y0, H, (i) => i === 5);
  posts.slice(1).forEach((p, i) => { if (i !== 5) film(b, p - (X1 - X0) / 20, Y0 - 0.002, (X1 - X0) / 10 - 0.05); });
  // A mat with metal ribs takes the dirt of the street.
  b.box('rubber', [0.27, Y0 + 0.85, 0.004], [1.7, 1.1, 0.008], { bevel: 0.002 });
  for (let k = 0; k < 21; k++) b.box('alu', [0.27, Y0 + 0.33 + k * 0.052, 0.0085], [1.66, 0.008, 0.004], { bevel: 0.001 });
  b.box('plastic', [1.16, Y0 + 0.055, 1.15], [0.08, 0.03, 0.12], { bevel: 0.008 });
  b.box('drumRed', [1.16, Y0 + 0.072, 1.19], [0.03, 0.004, 0.006], { bevel: 0 });
  b.label('entranceSign', [0.27, Y0 + 0.045, 1.72], [0.5, 0.12], Math.PI);
  b.anchor('entranceDoor', [0.27, Y0 + 0.05, 1.2]);
  // Lift lobby.
  b.box('wall', [cx, Y0 - 3.6, H / 2], [X1 - X0, 0.2, H], { bevel: 0 });
  for (const x of [-1.2, 1.7]) {
    b.box('anthracite', [x, Y0 - 3.48, 1.12], [1.26, 0.06, 2.24]);
    for (const s of [-1, 1]) b.box('brushed', [x + s * 0.276, Y0 - 3.44, 1.07], [0.545, 0.02, 2.1], { bevel: 0.002 });
    b.label('liftSign', [x, Y0 - 3.445, 2.33], [0.3, 0.12], Math.PI);
  }
  b.box('plastic', [0.25, Y0 - 3.48, 1.1], [0.09, 0.03, 0.2], { bevel: 0.004 });
  // Reception desk with the telephone; the counter faces the entrance walkway.
  b.in([-4.1, -18.4, 0], Math.PI / 2, () => {
    b.box('oak', [0, -0.35, 0.58], [2.6, 0.06, 0.96], { bevel: 0.006 });
    b.box('anthracite', [0, -0.335, 0.05], [2.56, 0.05, 0.1], { bevel: 0.002 });
    // Grooves with a metal strip divide the front; a rail for bags runs below the counter.
    b.trim(() => {
      for (let k = -2; k <= 2; k++) b.box('hole', [k * 0.52, -0.3802, 0.58], [0.006, 0.0012, 0.95], { bevel: 0 });
      b.box('brushed', [0, -0.3806, 0.86], [2.6, 0.0024, 0.012], { bevel: 0 });
      for (const q of [-1.05, 1.05]) b.box('brushed', [q, -0.398, 0.99], [0.024, 0.036, 0.024], { bevel: 0.003 });
    });
    b.cyl('brushed', [0, -0.42, 0.99], 0.011, 2.24, { segs: 18, rot: [0, Math.PI / 2, 0] });
    // Drawers under the desk, a lamp under the counter, the cable of the telephone.
    b.box('laminate', [-0.92, 0.02, 0.4], [0.42, 0.56, 0.62], { bevel: 0.004 });
    for (const [q, t] of [[0.19, 0.19], [0.39, 0.19], [0.595, 0.19]]) { b.box('laminate', [-0.92, 0.306, q], [0.412, 0.016, t], { bevel: 0.003 }); b.in([-0.92, 0.314, q + 0.05], Math.PI, () => pull(b, [0, 0, 0], 0.16, { m: 'anthracite', reach: 0.022 })); }
    b.box('panel', [0, -0.24, 1.0625], [2.2, 0.02, 0.005], { bevel: 0 });
    cable(b, [[0.53, -0.25, 1.1], [0.48, -0.2, 1.06], [0.46, -0.18, 0.9], [0.44, -0.2, 0.76]], 0.0028);
    b.box('laminate', [0, 0.02, 0.74], [2.48, 0.66, 0.03]);
    b.box('laminate', [0, -0.33, 1.08], [2.64, 0.26, 0.03]);
    for (const s of [-1, 1]) b.box('oak', [s * 1.27, 0.02, 0.53], [0.05, 0.66, 1.06]);
    b.solid([0, -0.05, 0.55], [2.64, 0.82, 1.1]);
    b.box('plastic', [0.62, -0.33, 1.115], [0.19, 0.2, 0.04], { bevel: 0.012 });
    b.box('plastic', [0.55, -0.33, 1.15], [0.05, 0.2, 0.035], { bevel: 0.014 });
    b.label('phone', [0.655, -0.33, 1.1356], [0.1, 0.13], 0, 0, true);
    b.anchor('phone', [0.6, -0.33, 1.15]);
    b.box('paper', [-0.5, 0.1, 0.757], [0.21, 0.297, 0.004], { bevel: 0, rot: [0, 0, 0.2] });
    mug(b, -0.1, 0.1, 0.755, 'ceramicBlue', 1);
    vaseOn(b, [-0.85, -0.33, 1.0955]);
  });
  chair(b, -5.2, -18.4, -Math.PI / 2 + 0.3);
  b.label('company', [X0 + 0.012, -19.2, 1.5], [2.4, 0.46], Math.PI / 2);
  plant(b, 6.5, -20.3, 0, { h: 1, s: 1.1 });
  plant(b, -7.7, -20.5, 0, { h: 0.95, s: 1.1 });
  // Coat rack.
  b.cyl('anthracite', [-7.5, -16.7, 0.9], 0.02, 1.8, { segs: 14, solid: true });
  b.cyl('anthracite', [-7.5, -16.7, 0.012], 0.2, 0.024);
  for (let k = 0; k < 4; k++) { const c = Math.cos(k * 1.57 + 0.4), n = Math.sin(k * 1.57 + 0.4), at = (q: number, z: number): V3 => [-7.5 + q * c, -16.7 + q * n, z]; tube(b, 'anthracite', [at(0.01, 1.66), at(0.06, 1.665), at(0.1, 1.69), at(0.125, 1.735), at(0.13, 1.775)], 0.0085, 10); b.sphere('oak', at(0.13, 1.782), 0.016, [1, 1, 1], 14); }
  b.sphere('oak', [-7.5, -16.7, 1.81], 0.028, [1, 1, 0.8], 18);
}

function kitchen(b: Builder) {
  const x = X0 + 0.31;
  for (let k = 0; k < 4; k++) {
    const y = -13.0 - k * 0.62;
    b.box('laminate', [x - 0.012, y, 0.49], [0.556, 0.616, 0.78], { bevel: 0.002 });
    const drawers = k === 2 ? [[0.23, 0.254], [0.49, 0.254], [0.75, 0.254]] : [[0.49, 0.774]];
    for (const [z, t] of drawers) {
      b.box('laminate', [x + 0.279, y, z], [0.018, 0.612, t], { bevel: 0.003 });
      b.in([x + 0.288, y, z + t / 2 - 0.05], Math.PI / 2, () => pull(b, [0, 0, 0], 0.22, { m: 'brushed', reach: 0.028, thick: 0.01 }));
    }
    if (k !== 1) {
      b.box('laminate', [X0 + 0.172, y, 1.9], [0.324, 0.616, 0.62], { bevel: 0.002 });
      b.box('laminate', [X0 + 0.344, y, 1.9], [0.018, 0.612, 0.614], { bevel: 0.003 });
      b.in([X0 + 0.353, y + (k % 2 ? 0.25 : -0.25), 1.68], Math.PI / 2, () => pull(b, [0, 0, 0], 0.1, { upright: true, m: 'brushed', reach: 0.024, thick: 0.009 }));
      b.box('panel', [X0 + 0.2, y, 1.587], [0.03, 0.5, 0.004], { bevel: 0 });
    }
  }
  b.box('anthracite', [x - 0.02, -13.93, 0.05], [0.5, 2.48, 0.1]);
  b.box('oak', [x + 0.01, -13.93, 0.9], [0.62, 2.5, 0.04]);
  b.solid([x, -13.93, 0.6], [0.64, 2.5, 1.2]);
  // Tiles behind the worktop, with a rail for cloths.
  b.box('ceramic', [X0 + 0.006, -13.93, 1.255], [0.012, 2.48, 0.67], { bevel: 0 });
  b.trim(() => { for (let k = 1; k < 7; k++) b.box('cabinetGrey', [X0 + 0.0124, -13.93, 0.92 + k * 0.0957], [0.0008, 2.48, 0.003], { bevel: 0 }); for (let k = 0; k <= 12; k++) for (let j = 0; j < 7; j++) b.box('cabinetGrey', [X0 + 0.0124, -15.1 + k * 0.2 - (j % 2) * 0.1, 0.968 + j * 0.0957], [0.0008, 0.003, 0.0957], { bevel: 0 }); });
  // Sink and tap.
  b.box('steel', [x, -13.62, 0.922], [0.4, 0.46, 0.004], { bevel: 0.001 });
  b.box('anthracite', [x + 0.01, -13.62, 0.9245], [0.32, 0.38, 0.002], { bevel: 0 });
  b.lathe('chrome', [x - 0.18, -13.62, 0.924], [[0, 0], [0.026, 0], [0.026, 0.006], [0.018, 0.012], [0.016, 0.07], [0.012, 0.076], [0, 0.076]], 28);
  tube(b, 'chrome', Array.from({ length: 15 }, (_, i): V3 => { const a = Math.min(1, Math.max(0, (i - 2) / 11)) * Math.PI; return [x - 0.1 - 0.08 * Math.cos(a), -13.62, i < 2 ? 0.99 + i * 0.09 : i > 13 ? 1.12 : 1.17 + 0.08 * Math.sin(a)]; }), 0.0095, 16);
  b.box('chrome', [x - 0.18, -13.585, 0.985], [0.012, 0.075, 0.01], { bevel: 0.003, rot: [0.3, 0, 0] });
  b.cyl('chrome', [x + 0.01, -13.62, 0.9262], 0.026, 0.002, { segs: 24 });
  // Coffee machine.
  b.box('plastic', [x - 0.04, -14.45, 1.11], [0.4, 0.3, 0.38], { round: 0.016 });
  b.box('brushed', [x + 0.2, -14.45, 0.972], [0.088, 0.23, 0.003], { bevel: 0.001 });
  b.trim(() => { for (let k = 0; k < 9; k++) b.box('hole', [x + 0.2, -14.538 + k * 0.022, 0.9738], [0.07, 0.008, 0.0006], { bevel: 0 }); for (const s of [-1, 1]) b.cyl('chrome', [x + 0.2, -14.45 + s * 0.018, 1.122], 0.006, 0.02, { segs: 14 }); });
  b.box('tubeGlass', [x - 0.09, -14.45, 1.345], [0.2, 0.22, 0.09], { bevel: 0.004 });
  b.box('plastic', [x - 0.09, -14.45, 1.394], [0.21, 0.23, 0.012], { bevel: 0.004 });
  b.box('anthracite', [x + 0.2, -14.45, 0.945], [0.1, 0.26, 0.05], { bevel: 0.006 });
  b.box('chrome', [x + 0.19, -14.45, 1.16], [0.07, 0.1, 0.06], { bevel: 0.008 });
  b.label('coffeePanel', [x + 0.1605, -14.45, 1.245], [0.22, 0.07], Math.PI / 2);
  // Notes on masking tape, as people leave them for each other.
  b.label('tapeCoffee', [x + 0.1606, -14.547, 1.19], [0.1, 0.02], Math.PI / 2, 0.03);
  b.label('tapeFridge', [x + 0.3306, -15.63, 1.64], [0.3, 0.042], Math.PI / 2, -0.03);
  mug(b, x + 0.205, -14.45, 0.9745, 'ceramic', 0.8, false);
  b.anchor('coffee', [x + 0.15, -14.45, 1.15]);
  for (let k = 0; k < 3; k++) mug(b, x - 0.1, -14.74 - k * 0.115, 0.921, k % 2 ? 'ceramicBlue' : 'ceramic', 0.3, false);
  // Fridge.
  b.box('steel', [x + 0.02, -15.56, 0.95], [0.62, 0.62, 1.88], { bevel: 0.01, solid: true });
  b.box('anthracite', [x + 0.332, -15.56, 1.22], [0.004, 0.6, 0.006], { bevel: 0 });
  for (const z of [1.47, 0.97]) b.in([x + 0.33, -15.31, z], Math.PI / 2, () => pull(b, [0, 0, 0], 0.4, { upright: true, m: 'brushed', reach: 0.045, thick: 0.017 }));
  b.box('anthracite', [x + 0.3315, -15.56, 0.055], [0.003, 0.56, 0.07], { bevel: 0 });
  // High table and bar stools.
  b.box('oak', [-5.2, -14.2, 1.06], [0.8, 1.8, 0.04], { bevel: 0.008 });
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) b.box('anthracite', [-5.2 + e * 0.27, -14.2 + s * 0.7, 0.52], [0.045, 0.045, 1.04], { bevel: 0.004 });
    for (const z of [0.0225, 1.018]) b.box('anthracite', [-5.2, -14.2 + s * 0.7, z], [0.5, 0.044, 0.044], { bevel: 0.004 });
  }
  b.box('anthracite', [-5.2, -14.2, 0.3], [0.03, 1.36, 0.03], { bevel: 0.004 });
  b.solid([-5.2, -14.2, 0.55], [0.8, 1.8, 1.1]);
  for (const [sx, sy] of [[-1, -0.45], [-1, 0.45], [1, -0.45], [1, 0.45]]) {
    const px = -5.2 + sx * 0.72, py = -14.2 + sy;
    barStool(b, px, py);
  }
  b.anchor('stool', [-4.48, -13.75, 0.85]);
  mug(b, -5.1, -13.9, 1.081, 'ceramic', 2.2);
}

function printerCorner(b: Builder) {
  const x = 3.6, y = Y0 + 0.5;
  b.box('laminate', [x, y, 0.53], [0.62, 0.62, 0.98], { bevel: 0.012 });
  b.box('anthracite', [x, y, 0.02], [0.56, 0.56, 0.04]);
  for (const z of [0.2, 0.42, 0.64]) {
    b.box('anthracite', [x, y + 0.311, z + 0.1], [0.56, 0.004, 0.006], { bevel: 0 });
    b.box('plastic', [x, y + 0.315, z], [0.2, 0.012, 0.03]);
  }
  b.box('plastic', [x, y, 1.07], [0.62, 0.6, 0.1], { bevel: 0.012 });
  // Scanner lid with its feeder: a raised hopper, a sloping paper guide and the slot between them.
  b.box('laminate', [x - 0.02, y - 0.02, 1.145], [0.56, 0.5, 0.05], { bevel: 0.016 });
  b.box('laminate', [x - 0.14, y - 0.03, 1.205], [0.3, 0.42, 0.07], { bevel: 0.026 });
  b.box('anthracite', [x + 0.018, y - 0.03, 1.2], [0.012, 0.34, 0.022], { bevel: 0.002 });
  b.box('plastic', [x + 0.11, y - 0.03, 1.212], [0.2, 0.32, 0.008], { bevel: 0.003, rot: [0, -0.2, 0] });
  for (const s of [-1, 1]) b.box('anthracite', [x + 0.11, y - 0.03 + s * 0.12, 1.226], [0.12, 0.008, 0.02], { bevel: 0.002, rot: [0, -0.2, 0] });
  // Vents, the seam of the service door and castors.
  for (let k = 0; k < 7; k++) b.box('anthracite', [x + 0.311, y - 0.12, 0.72 + k * 0.022], [0.004, 0.22, 0.009], { bevel: 0 });
  for (const s of [-1, 1]) b.box('anthracite', [x + 0.311, y + s * 0.27, 0.5], [0.003, 0.004, 0.86], { bevel: 0 });
  b.box('anthracite', [x - 0.1, y + 0.312, 0.985], [0.36, 0.006, 0.035], { bevel: 0 });
  b.box('plastic', [x + 0.18, y + 0.31, 1.13], [0.2, 0.12, 0.02], { bevel: 0.006 });
  b.label('printerPanel', [x + 0.18, y + 0.31, 1.1406], [0.16, 0.09], Math.PI, 0, true);
  b.label('tapePrinter', [x - 0.12, y + 0.3106, 0.7], [0.22, 0.03], Math.PI, 0.025);
  // Output tray where the guest pass appears.
  b.box('anthracite', [x - 0.1, y + 0.39, 0.955], [0.34, 0.16, 0.012], { bevel: 0.004 });
  b.anchor('printer', [x - 0.1, y + 0.39, 0.963]);
  b.solid([x, y + 0.05, 0.6], [0.66, 0.74, 1.2]);
  // Paper shelf and shredder.
  b.in([x + 1.1, y - 0.1, 0], 0, () => {
    for (const s of [-1, 1]) b.box('anthracite', [s * 0.445, 0, 0.6], [0.03, 0.36, 1.2]);
    for (const z of [0.12, 0.48, 0.84, 1.18]) b.box('laminate', [0, 0, z], [0.86, 0.36, 0.025]);
    for (const z of [0.1335, 0.4935]) for (let k = 0; k < 3; k++) for (let i = 0; i < 2 + 2 * (k % 2); i++) {
      // Wrapped reams, stacked by hand: each is turned a little and carries a coloured label on its front.
      const yaw = 0.05 * Math.sin(k * 5 + i * 2.3 + z * 9), at: V3 = [-0.26 + k * 0.26, 0.004 * Math.sin(i * 4 + k), z + 0.026 + i * 0.053];
      b.in(at, yaw, () => { b.box('paper', [0, 0, 0], [0.212, 0.297, 0.05], { bevel: 0.005 }); b.box((k + i) % 3 ? 'bookB' : 'felt', [0, 0.149, 0], [0.12, 0.002, 0.03], { bevel: 0 }); });
    }
    // An archive box with a lid and a grip.
    b.box('cardboard', [-0.2, 0, 0.915], [0.3, 0.26, 0.12]);
    b.box('cardboard', [-0.2, 0, 0.987], [0.312, 0.272, 0.028], { bevel: 0.003 });
    b.box('anthracite', [-0.2, 0.131, 0.925], [0.08, 0.002, 0.022], { bevel: 0 });
    b.solid([0, 0, 0.6], [0.9, 0.4, 1.2]);
  });
  b.box('plastic', [x - 0.75, y - 0.12, 0.3], [0.36, 0.26, 0.6], { bevel: 0.015, solid: true });
  b.box('anthracite', [x - 0.75, y - 0.12, 0.602], [0.24, 0.02, 0.004], { bevel: 0 });
  b.box('anthracite', [x - 0.75, y + 0.011, 0.47], [0.36, 0.003, 0.006], { bevel: 0 });
  b.box('facadeGlass', [x - 0.75, y + 0.011, 0.24], [0.1, 0.003, 0.26], { bevel: 0 });
}

function booths(b: Builder) {
  for (const [k, x] of [4.2, 5.6].entries()) b.in([x, -14.6, 0], 0, () => {
    for (const s of [-1, 1]) { b.box('felt', [s * 0.62, 0, 1.12], [0.08, 1.2, 2.24], { bevel: 0.012 }); b.solid([s * 0.62, 0, 1.1], [0.1, 1.2, 2.2]); }
    b.box('felt2', [0, 0.57, 1.12], [1.16, 0.06, 2.24], { bevel: 0.01 });
    b.solid([0, 0.5, 1.1], [1.2, 0.2, 2.2]);
    b.box('anthracite', [0, 0, 2.28], [1.36, 1.24, 0.08], { bevel: 0.01 });
    b.box('panel', [0, 0, 2.235], [0.3, 0.3, 0.008], { bevel: 0 });
    // Quilted cloth: seams on the walls, a welt along the open edge, a socket at the desk.
    b.trim(() => {
      for (const s of [-1, 1]) {
        for (const z of [0.56, 1.12, 1.68]) for (const q of [-1, 1]) tube(b, 'felt', [[s * 0.62 + q * 0.0405, -0.59, z], [s * 0.62 + q * 0.0405, 0.53, z]], 0.0026, 4);
        tube(b, 'felt2', [[s * 0.62, -0.602, 0.02], [s * 0.62, -0.602, 2.22]], 0.006, 6);
      }
      for (const q of [-0.29, 0, 0.29]) tube(b, 'felt2', [[q, 0.539, 1.02], [q, 0.539, 2.2]], 0.0026, 4);
      for (const q of [-1, 1]) b.cyl('anthracite', [q * 0.62, -0.5, 0.006], 0.025, 0.012, { segs: 14 });
    });
    b.box('plastic', [0.42, 0.536, 1.1], [0.15, 0.008, 0.075], { bevel: 0.003 });
    for (const q of [-1, 1]) b.cyl('hole', [0.42 + q * 0.035, 0.5316, 1.1], 0.019, 0.0012, { segs: 20, rot: [Math.PI / 2, 0, 0] });
    b.box('laminate', [0, 0.36, 0.98], [1.14, 0.34, 0.03]);
    b.box('anthracite', [0, -0.12, 0.48], [0.4, 0.32, 0.04]);
    b.box('fabric', [0, -0.12, 0.535], [0.4, 0.32, 0.07], { round: 0.03, steps: 4 });
    b.box('anthracite', [0, -0.12, 0.23], [0.06, 0.06, 0.46]);
    b.solid([0, 0.2, 0.5], [1.1, 0.8, 1]);
    if (k === 0) {
      b.box('notebook', [0.1, 0.34, 1.002], [0.15, 0.21, 0.012], { rot: [0, 0, 0.2] });
      b.cyl('alu', [0.1, 0.34, 1.0125], 0.0045, 0.14, { segs: 10, rot: [Math.PI / 2, 0, 0.5] });
      b.anchor('notebook', [0.1, 0.34, 1]);
    } else { b.label('tapeBooth', [0.1, 0.5392, 1.5], [0.3, 0.04], 0, -0.03); b.in([-0.2, 0.32, 0.245], 0.4, () => headphones(b, 0, 0, 0)); }
  });
}

function islands(b: Builder) {
  const chairs: [number, number, number][] = [];
  [-6, -1.5, 3].forEach((cy, iy) => {
    for (const [side, xs] of [['R', [1.8, 3.4, 5]], ['L', [-6.6, -5, -3.4]]] as const) {
      b.box('felt', [xs[1], cy, 0.908], [4.8, 0.03, 0.4], { bevel: 0.01 });
      // Three panels in a slim frame.
      for (const s of [-0.5, 0.5]) b.box('anthracite', [xs[1] + s * 1.6, cy, 0.908], [0.006, 0.0312, 0.401], { bevel: 0 });
      b.box('alu', [xs[1], cy, 1.1095], [4.79, 0.016, 0.004], { bevel: 0 });
      b.trim(() => {
        // The cloth is sewn around its board: a welt along the edge of each panel, on both sides.
        for (const k of [-1, 0, 1]) for (const s of [-1, 1]) {
          const px = xs[1] + k * 1.6, w = 0.784, y = cy + s * 0.0152;
          tube(b, 'felt', [[px - w, y, 0.722], [px + w, y, 0.722], [px + w, y, 1.094], [px - w, y, 1.094], [px - w, y, 0.722]], 0.0016, 4);
        }
        for (const s of [-1, 1]) b.box('anthracite', [xs[1] + s * 2.4, cy, 0.908], [0.008, 0.036, 0.404], { bevel: 0.002 });
        for (const k of [-0.75, 0.75]) b.box('anthracite', [xs[1] + k * 1.6, cy, 0.75], [0.05, 0.044, 0.1], { bevel: 0.003 });
      });
      b.box('anthracite', [xs[1], cy, 0.69], [4.7, 0.05, 0.06]);
      b.cyl('plastic', [xs[1] + 0.6, cy, 0.33], 0.025, 0.66, { segs: 12 });
      xs.forEach((x, ix) => {
        for (const f of [-1, 1]) {
          const y = cy + f * 0.4, id = `desk_${side}${iy}_${ix}_${f < 0 ? 'S' : 'N'}`, target = id === 'desk_R1_2_S';
          desk(b, x, y, f);
          monitor(b, x, cy + f * 0.17, f, target ? 'lockscreen' : b.random() < 0.12 ? 'screensaver' : 'off', id in DECOYS);
          if (target) continue;
          chairs.push([x + b.uniform(-0.2, 0.2), y + f * b.uniform(0.74, 1), (f < 0 ? 0 : Math.PI) + b.uniform(-0.5, 0.5)]);
          // Props use separate lanes of the desk, so they cannot cut into each other.
          const front = y + f * 0.17;
          if (b.random() < 0.6) keyboard(b, x, front, b.uniform(-0.04, 0.04));
          else laptop(b, x + b.uniform(-0.1, 0.1), front, b.uniform(-0.2, 0.2));
          if (b.random() < 0.5) mug(b, x + 0.5 + b.uniform(0, 0.12), y + b.uniform(-0.08, 0.08), 0.748, b.pick(['ceramic', 'ceramicBlue'] as const), b.uniform(0, 6), b.random() < 0.5);
          if (b.random() < 0.3) b.loose('bottle', [x + 0.48, y + f * 0.28, 0.748], 0, () => bottle(b));
          const left = b.random();
          if (left < 0.35) b.box('paper', [x - 0.56, y + f * 0.12, 0.75], [0.21, 0.297, 0.003], { bevel: 0, rot: [0, 0, b.uniform(-0.2, 0.2)] });
          else if (left < 0.6) headphones(b, x - 0.56, y + f * 0.1, b.uniform(0, 6));
          else if (left < 0.75) b.in([x - 0.56, y, 0], (f < 0 ? 0 : Math.PI) + 0.3, () => { b.box('oak', [0, 0, 0.828], [0.13, 0.012, 0.16]); b.label('photo', [0, -0.0065, 0.828], [0.11, 0.14]); });
          if (DECOYS[id]) {
            const nx = x - f * 0.27, ny = cy + f * (0.17 + 0.0158);
            b.label(DECOYS[id], [nx, ny, 1.14], [0.076, 0.076], f < 0 ? 0 : Math.PI, -0.06);
            b.anchor(DECOYS[id], [nx, ny, 1.14]);
          }
        }
      });
    }
  });
  for (const [x, y, yaw] of chairs) chair(b, x, y, yaw);
  // A basket at the end of every row, and what missed it.
  for (const [k, cy] of [-6, -1.5, 3].entries()) for (const x of [-2.35, 0.75]) {
    basket(b, x, cy + 0.34 * (k % 2 ? 1 : -1));
    if (x < 0) crumple(b, x + 0.3, cy + 0.16 + k * 0.1, 0, k);
  }
}
const basket = (b: Builder, x: number, y: number) => b.loose('basket', [x, y, 0], 0, () => { wasteBasket(b); b.solid([0, 0, 0.16], [0.26, 0.26, 0.32]); });
const vaseOn = (b: Builder, at: V3) => b.loose('vase', at, at[0] * 3, () => { vase(b); bunch(b, 0.03); });
const crumple = (b: Builder, x: number, y: number, z: number, k: number) => b.loose('ball', [x, y, z], k * 1.9, () => crumpled(b, [0, 0, 0.036], 0.036, 5));

/** Between the stairs and the desks: a place to wait and to stand together. The flood comes through here first. */
function landing(b: Builder) {
  const top = 0.5645;
  b.loose('sideTable', [0.92, -10.5, 0], 0, () => { sideTable(b); b.solid([0, 0, 0.28], [0.46, 0.46, 0.56]); });
  vaseOn(b, [0.92, -10.5, top]);
  mug(b, 1.07, -10.42, top, 'ceramicBlue', 2.4);
  for (const [x, y, yaw] of [[1.05, -11.2, 0.2], [0.95, -9.75, 2.8]] as const) chair(b, x, y, yaw, { fabric: 'fabricBlue', arms: false });
  plant(b, -0.4, -10.9, 0, { h: 1.25, s: 1.05 });
  b.loose('flipchart', [-1.45, -9.3, 0], 0.5, () => { b.in([0, 0, 0.007], 0, () => obstacle(b, 'flipchart')); b.solid([0, 0.02, 0.75], [0.46, 0.4, 1.5]); });
  chair(b, -0.35, -8.6, 2.5);
}

function targetDesk(b: Builder) {
  const { x, y, monitorY } = TARGET;
  keyboard(b, x - 0.02, y - 0.2, 0.02);
  b.box('felt2', [x + 0.35, y - 0.19, 0.75], [0.22, 0.2, 0.003], { bevel: 0 });
  b.sphere('plastic', [x + 0.35, y - 0.2, 0.768], 0.03, [1, 1.7, 0.6]);
  mug(b, x + 0.43, y + 0.03, 0.748, 'ceramic', 0.35);
  b.box('notebook', [x - 0.52, y + 0.08, 0.755], [0.15, 0.21, 0.012], { bevel: 0.002, rot: [0, 0, 0.25] });
  b.cyl('alu', [x - 0.5, y + 0.09, 0.7655], 0.0045, 0.14, { segs: 12, rot: [Math.PI / 2, 0, 0.25] });
  plant(b, x + 0.68, y + 0.2, 0.748, { h: 0.32, s: 0.42, solid: false });
  b.label('note', [x + 0.28, monitorY - 0.0156, 1.13], [0.076, 0.076], 0, 0.07);
  b.label('standup', [x - 0.27, monitorY - 0.0156, 0.905], [0.076, 0.06], 0, -0.05);
  b.anchor('note', [x + 0.28, monitorY - 0.016, 1.13]);
  b.anchor('seat', [x, y + 0.2, 1]);
}
/** A separate object: the camera replaces it when the player sits down. */
export const buildTargetChair = (b: Builder) => chair(b, TARGET.x - 0.12, TARGET.y - 0.92, 0.25, { solid: false });

function quietZone(b: Builder) {
  for (const y of [-11.4, -4, 0.6, 5.2, 8]) plant(b, 6.6, y, 0, { h: b.uniform(0.75, 1), s: b.uniform(0.95, 1.05) });
  b.in([6.3, -8.8, 0], -Math.PI / 2, () => {
    sofa(b);
  });
  b.anchor('sofa', [6.3, -8.8, 0.6]);
  b.in([5, -8.8, 0], 0, () => coffeeTable(b));
  b.solid([5, -8.8, 0.22], [0.6, 0.6, 0.44]);
  mug(b, 5.1, -8.66, 0.436, 'ceramicBlue', 1);
  // Two magazines, one left open on its face.
  for (const [k, m] of (['bookB', 'coral'] as const).entries()) b.box(m, [4.86, -8.86, 0.4385 + k * 0.0052], [0.21, 0.275, 0.005], { bevel: 0.0008, rot: [0, 0, 0.3 + k * 0.22] });
  vaseOn(b, [4.95, -8.62, 0.436]);
  // Bookcase on the west wall.
  b.in([X0 + 0.2, -10.8, 0], Math.PI / 2, () => {
    for (const s of [-1, 1]) b.box('oak', [s * 0.785, 0, 0.95], [0.03, 0.34, 1.9]);
    b.box('oak', [0, 0.16, 0.95], [1.54, 0.015, 1.9], { bevel: 0 });
    for (let k = 0; k < 6; k++) b.box('oak', [0, -0.01, 0.05 + k * 0.365], [1.54, 0.32, 0.025]);
    for (let k = 0; k < 5; k++) {
      let x = -0.74;
      const end = b.uniform(-0.1, 0.7);
      while (x < end) {
        const w = b.uniform(0.018, 0.045), h = b.uniform(0.2, 0.29);
        const m = b.pick(['bookA', 'bookB', 'bookC', 'notebook', 'paper'] as const);
        b.in([x + w / 2, 0.02 + 0.007 * Math.sin(x * 70 + k), 0.063 + k * 0.365], 0, () => book(b, m, [w - 0.001, 0.2, h]));
        x += w;
      }
    }
    b.box('anthracite', [0, -0.13, 0.019], [1.53, 0.02, 0.036], { bevel: 0 });
    b.solid([0, 0, 0.95], [1.6, 0.36, 1.9]);
  });
  // Lockers; number 7 is open.
  for (let j = 0; j < 10; j++) {
    const y = 1.2 + j * 0.5, x = X0 + 0.25;
    if (j === 6) {
      for (const s of [-1, 1]) b.box('laminate', [x, y + s * 0.237, 0.95], [0.48, 0.016, 1.9]);
      b.box('laminate', [x - 0.23, y, 0.95], [0.02, 0.458, 1.9]);
      for (const z of [0.01, 0.95, 1.4, 1.89]) b.box('laminate', [x + 0.01, y, z], [0.46, 0.458, 0.02]);
      b.in([x + 0.25, y + 0.245, 0], 1.75, () => b.box('laminate', [0.24, -0.009, 0.95], [0.48, 0.016, 1.88]));
      b.box('bookA', [x, y, 1.03], [0.3, 0.2, 0.14], { bevel: 0.03 });
      b.label('lockerNote', [x - 0.2195, y, 1.62], [0.21, 0.28], Math.PI / 2, 0.04);
      b.anchor('locker', [x - 0.2, y, 1.6]);
    } else {
      b.box('laminate', [x - 0.009, y, 0.95], [0.462, 0.496, 1.9], { bevel: 0.001 });
      b.box('laminate', [x + 0.231, y, 0.965], [0.018, 0.488, 1.856], { bevel: 0.0025 });
      b.trim(() => { b.cyl('brushed', [x + 0.2415, y + 0.17, 0.88], 0.011, 0.005, { segs: 20, rot: [0, Math.PI / 2, 0] }); b.box('hole', [x + 0.2443, y + 0.17, 0.88], [0.0005, 0.0016, 0.01], { bevel: 0 }); });
      b.in([x + 0.24, y, 1], Math.PI / 2, () => { pull(b, [0.17, 0, 0], 0.13, { upright: true, m: 'anthracite', reach: 0.024 }); vent(b, 'cabinetGrey', [0, 0, 0.8], 0.2, 3, 0.022); vent(b, 'cabinetGrey', [0, 0, -0.86], 0.2, 3, 0.022); });
      b.label(`locker${j + 1}`, [x + 0.2405, y, 1.65], [0.09, 0.06], Math.PI / 2);
    }
  }
  // What nobody found another place for lies on top.
  b.in([X0 + 0.24, 1.6, 1.9], 0.1, () => { b.box('cardboard', [0, 0, 0.11], [0.34, 0.44, 0.22], { bevel: 0.003 }); b.box('boxTape', [0, 0, 0.2205], [0.05, 0.44, 0.001], { bevel: 0 }); });
  for (const [k, m] of (['bookA', 'bookC', 'bookB', 'bookA'] as const).entries()) b.in([X0 + 0.22, 2.35 + k * 0.078, 1.9], Math.PI / 2, () => binder(b, m, [0.074, 0.28, 0.315]));
  b.solid([X0 + 0.25, 3.45, 0.95], [0.5, 5, 1.9]);
}

function meetingRow(b: Builder) {
  // Glass partition; the frosted band runs at eye level. The Meeting 2 door leaf is a separate object.
  const d0 = MEETING_DOOR.x - MEETING_DOOR.w / 2, d1 = MEETING_DOOR.x + MEETING_DOOR.w / 2;
  for (const [a, c] of [[X0, d0], [d1, X1]]) {
    const cx = (a + c) / 2, w = c - a;
    b.wall('glass', [cx, Y1, H / 2], [w, H]);
    b.solid([cx, Y1, H / 2], [w, 0.12, H]);
    b.box('alu', [cx, Y1, 0.03], [w, 0.07, 0.06], { bevel: 0.003 });
  }
  b.wall('glass', [MEETING_DOOR.x, Y1, 2.58], [MEETING_DOOR.w, 0.84]);
  const posts = [X0 + 0.03, -6.7, -5.3, -4.53, -3.3, -2.1, -0.85, d0 - 0.025, d1 + 0.025, 2.1, 3.8, 5.5, X1 - 0.1], gap = (i: number) => i === 7 || [-6.7, -3.3].includes(posts[i]);
  beads(b, posts, Y1, H, gap);
  for (let i = 1; i < posts.length; i++) if (!gap(i - 1)) film(b, (posts[i - 1] + posts[i]) / 2, Y1 - 0.0025, posts[i] - posts[i - 1] - 0.05);
  for (const x of [X0 + 0.03, -6.7, -5.3, -4.53, -3.3, -2.1, -0.85, d0 - 0.025, d1 + 0.025, 2.1, 3.8, 5.5, X1 - 0.1]) b.box('alu', [x, Y1, H / 2], [0.05, 0.08, H], { bevel: 0.003 });
  b.box('alu', [(X0 + X1) / 2, Y1, H - 0.06], [X1 - X0, 0.1, 0.12], { bevel: 0.003 });
  b.box('alu', [MEETING_DOOR.x, Y1, 2.13], [MEETING_DOOR.w, 0.08, 0.05], { bevel: 0.003 });
  for (const x of [-0.86, -4.53]) b.box('wall', [x, (Y1 + Y2) / 2 + 0.03, H / 2], [0.12, Y2 - Y1 - 0.06, H], { bevel: 0, solid: true });
  // The wall to the sorting room, with its door; the leaf is a separate object.
  const { x: sx, w: sw, h: sh } = SORTING_DOOR, s0 = sx - sw / 2, s1 = sx + sw / 2;
  b.box('accent', [(MEETING.x + s0) / 2, Y2 + 0.1, H / 2], [s0 - MEETING.x, 0.2, H], { bevel: 0, solid: true });
  b.box('accent', [(s1 + X1) / 2, Y2 + 0.1, H / 2], [X1 - s1, 0.2, H], { bevel: 0, solid: true });
  b.box('accent', [sx, Y2 + 0.1, (sh + H) / 2], [sw, 0.2, H - sh], { bevel: 0 });
  doorFrame(b, sx, Y2, sw, sh);
  b.box('alu', [sx, Y2 + 0.1, 0.004], [sw, 0.24, 0.008], { bevel: 0.002 });
  b.label('sortingSign', [sx, Y2 - 0.004, sh + 0.2], [0.75, 0.15]);
  b.box('plastic', [s0 - 0.16, Y2 - 0.015, 1.12], [0.08, 0.03, 0.13], { bevel: 0.008 });
  b.box('led', [s0 - 0.16, Y2 - 0.031, 1.16], [0.03, 0.003, 0.006], { bevel: 0 });
  b.anchor('sortingDoor', [sx, Y2 - 0.05, 1.2]);
  // The bake sees a closed door: no light falls in from behind.
  if (b.baking) b.box('door', [sx, Y2 + 0.03, sh / 2], [sw, 0.04, sh], { bevel: 0 });
  b.box('wall', [(X0 - 0.8) / 2, Y2 + 0.1, H / 2], [-0.8 - X0, 0.2, H], { bevel: 0, solid: true });
  // Two furnished neighbours with closed doors.
  for (const [k, x] of [-6.4, -2.7].entries()) {
    b.in([x + 0.45 + 0.5, Y1 - 0.03, 0], Math.PI, () => glassLeaf(b, 1, 2.1));
    b.box('alu', [x + 0.45, Y1, 2.14], [1.35, 0.08, 0.05], { bevel: 0.003 });
    b.label(k ? 'sign3' : 'sign1', [x + 0.45, Y1 - 0.055, 2.3], [0.55, 0.14]);
    b.box('oak', [x, Y1 + 3, 0.73], [1.1, 2.4, 0.04], { bevel: 0.008 });
    b.box('anthracite', [x, Y1 + 3, 0.355], [0.5, 0.12, 0.71]);
    for (const s of [-1, 1]) for (const dy of [-0.6, 0.6]) chair(b, x + s * 0.95, Y1 + 3 + dy, s > 0 ? Math.PI / 2 : -Math.PI / 2, { solid: false });
  }
  b.label('sign2', [MEETING_DOOR.x, Y1 - 0.045, 2.3], [0.55, 0.14]);
  b.box('plastic', [d1 + 0.14, Y1 - 0.035, 1.18], [0.11, 0.03, 0.19], { bevel: 0.01 });
  b.label('keypad', [d1 + 0.14, Y1 - 0.0512, 1.18], [0.095, 0.17]);
  b.anchor('keypad', [d1 + 0.14, Y1 - 0.05, 1.18]);
  meeting(b);
}

function meeting(b: Builder) {
  const { x: mx, y: my, d } = MEETING, at = (x: number, y: number, z: number): V3 => [mx + x, my + y, z];
  const skirting = SORTING_DOOR.x - SORTING_DOOR.w / 2 - 0.05 - mx;
  b.box('anthracite', at(skirting / 2, d - 0.006, 0.04), [skirting, 0.012, 0.08], { bevel: 0.002 });
  // Course: 10 x 7 cells of masking tape.
  const cs = COURSE.cell, ox = COURSE.x, oy = COURSE.y;
  // The bake leaves the lines out: the floor under them would darken what lies next to them.
  if (!b.baking) for (let i = 0; i <= 10; i++) b.box('tape', [ox + i * cs, oy + 3.5 * cs, 0.0015], [0.025, 7 * cs + 0.025, 0.003], { bevel: 0 });
  if (!b.baking) for (let j = 0; j <= 7; j++) b.box('tape', [ox + 5 * cs, oy + j * cs, 0.0018], [10 * cs, 0.025, 0.0036], { bevel: 0 });
  const [gx, gy] = cellCentre(9, 6);
  for (const s of [-1, 1]) {
    b.box('tapeGoal', [gx, gy + s * 0.215, 0.0018], [0.45, 0.02, 0.0036], { bevel: 0 });
    b.box('tapeGoal', [gx + s * 0.215, gy, 0.0015], [0.02, 0.45, 0.003], { bevel: 0 });
  }
  b.label('start', [cellCentre(0, 0)[0], oy - 0.12, 0.003], [0.44, 0.13], 0, 0, true);
  b.label('goal', [ox + 5 + 0.12, gy, 0.003], [0.44, 0.13], Math.PI / 2, 0, true);
  // Table against the back wall, TV, video bar.
  b.box('oak', at(3.7, 5.46, 0.73), [2.9, 0.95, 0.04], { bevel: 0.006 });
  for (const s of [-1, 1]) {
    // Welded frames: a foot on glides, two posts, and the bar that the top is screwed to.
    b.box('anthracite', at(3.7 + s * 1.2, 5.46, 0.03), [0.08, 0.8, 0.036], { bevel: 0.004 });
    for (const y of [-0.24, 0.24]) b.box('anthracite', at(3.7 + s * 1.2, 5.46 + y, 0.365), [0.06, 0.06, 0.634], { bevel: 0.005 });
    b.box('anthracite', at(3.7 + s * 1.2, 5.46, 0.695), [0.08, 0.8, 0.03], { bevel: 0.003 });
    b.trim(() => { for (const y of [-0.36, 0.36]) b.cyl('rubber', at(3.7 + s * 1.2, 5.46 + y, 0.006), 0.022, 0.012, { segs: 14 }); });
  }
  for (const y of [-0.24, 0.24]) b.box('anthracite', at(3.7, 5.46 + y, 0.685), [2.32, 0.05, 0.05], { bevel: 0.003 });
  b.trim(() => {
    // A flap over the sockets, with a brush for the cables.
    b.box('anthracite', at(4.35, 5.46, 0.7508), [0.36, 0.13, 0.0016], { bevel: 0.0006 });
    b.box('alu', at(4.35, 5.452, 0.7525), [0.344, 0.098, 0.003], { bevel: 0.001 });
    b.box('hole', at(4.35, 5.5135, 0.7518), [0.3, 0.012, 0.0008], { bevel: 0 });
  });
  b.solid(at(3.7, 5.46, 0.4), [2.9, 0.95, 0.8]);
  for (const [x, y, yaw] of [[1.7, 5.45, -Math.PI / 2 + 0.15], [0.65, 5.3, Math.PI + 0.4]] as const) chair(b, mx + x, my + y, yaw, { fabric: 'fabricBlue' });
  b.lathe('plastic', at(3.4, 5.35, 0.751), [[0, 0], [0.12, 0], [0.13, 0.012], [0.09, 0.035], [0.05, 0.045], [0, 0.046]], 36);
  b.box('plastic', at(4, d - 0.03, 1.62), [1.46, 0.04, 0.84]);
  b.label('tv', at(4, d - 0.0515, 1.62), [1.43, 0.805]);
  b.anchor('tv', at(4, d - 0.05, 1.62));
  b.box('plastic', at(4, d - 0.06, 1.12), [0.6, 0.08, 0.06], { bevel: 0.01 });
  b.cyl('screenOff', at(4, d - 0.102, 1.12), 0.018, 0.006, { rot: [Math.PI / 2, 0, 0] });
  // Whiteboard with the robot API.
  b.box('whiteboard', at(0.02, 3.4, 1.5), [0.02, 2.2, 1.2]);
  b.box('alu', at(0.011, 3.4, 1.5), [0.02, 2.24, 1.24]);
  b.label('whiteboardRobot', at(0.0305, 3.4, 1.5), [2.16, 1.16], Math.PI / 2);
  b.anchor('whiteboard', at(0.03, 3.4, 1.5));
  // Projector.
  b.cyl('alu', at(4, 2.6, 2.86), 0.02, 0.27, { segs: 16 });
  b.box('laminate', at(4, 2.6, 2.68), [0.34, 0.28, 0.1], { bevel: 0.02 });
  b.cyl('screenOff', at(4.08, 2.745, 2.68), 0.03, 0.012, { rot: [Math.PI / 2, 0, 0] });
}

function lamps(b: Builder) {
  // The flood took most of the circuits: one light in five still burns, and the low sun has to do the rest.
  for (const [i, x] of [-6.4, -4, -1.6, 0.8, 3.2, 5.6].entries()) for (let k = 0, y = -19.5; y < 8; k++, y += 3) if (x < WELL.x0 - 0.5 || x > WELL.x1 + 0.5 || y > FIRE_DOOR.y + 0.7 || y < WELL.y0 - 0.8) b.plane((i * 3 + k * 2) % 5 === 4 ? 'panel' : 'panelOff', [x, y, H - 0.004], [0.6, 1.2], true);
  for (const x of [1.2, 3.2, 5.2]) for (const y of [11, 13]) {
    b.cyl('downlight', [x, y, H - 0.003], 0.08, 0.004);
    b.lathe('alu', [x, y, H - 0.008], [[0.08, 0.008], [0.082, 0], [0.098, 0.002], [0.1, 0.008]], 32);
  }
  if (b.baking) b.plane('panel', [3.2, 12, H - 0.02], [4, 2], true);
  for (const x of [-6.4, -2.7]) b.plane('panel', [x, 12, H - 0.004], [0.6, 1.2], true);
  for (const x of [-1.2, 1.7]) b.plane('panel', [x, Y0 - 1.8, H - 0.004], [1.2, 0.6], true);
  // Sprinklers and vents.
  for (const x of [-5.2, -0.4, 4.4]) for (let y = -18; y < 9; y += 6) {
    b.cyl('chrome', [x, y, H - 0.02], 0.012, 0.04, { segs: 12 });
    b.cyl('chrome', [x, y, H - 0.042], 0.022, 0.003, { segs: 16 });
  }
  for (const y of [-15.5, -6.5, 2.5]) for (const x of [-2.8, 4.4]) {
    b.box('alu', [x, y, H - 0.006], [0.58, 0.58, 0.01], { bevel: 0.003 });
    for (let k = 0; k < 9; k++) b.box('anthracite', [x, y - 0.24 + k * 0.06, H - 0.0125], [0.5, 0.025, 0.004], { bevel: 0 });
  }
}

/** Trees and buildings behind the windows; the street is 12 m below. */
export function buildOutside(b: Builder) {
  b.plane('grass', [60, 0, -12], [400, 400]);
  // A crown reaches 1.6 times its size around the trunk; not a leaf touches the glass.
  const clear = (h: number) => X1 + 2.4 + 1.6 * h * 0.36;
  for (let k = 0; k < 18; k++) {
    const h = b.uniform(12, 16.5);
    tree(b, clear(h) + b.uniform(0, 1) ** 1.6 * 15, -30 + k * 3 + b.uniform(-1, 1), h, h * 0.36, { z: -12, cards: 1700, size: 0.4, twigs: 2, seed: k + 3, tone: k % 5 === 2 ? AUTUMN : GREEN });
  }
  for (let k = 0; k < 9; k++) {
    const h = 24 + b.uniform(-6, 12), x = b.uniform(95, 150), y = -80 + k * 22;
    b.box('farBuilding', [x, y, -12 + h / 2], [18, 16, h], { bevel: 0 });
    for (let f = 1; f < h / 3.5 - 1; f++) b.box('facadeGlass', [x - 9, y, -12 + f * 3.5 + 1.2], [0.1, 15, 1.5], { bevel: 0 });
  }
  // The trees go on past the rooms in the north.
  for (let k = 0; k < 3; k++) {
    const h = b.uniform(12, 16.5);
    tree(b, clear(h) + b.uniform(0, 1) ** 1.6 * 15, 24 + k * 3 + b.uniform(-1, 1), h, h * 0.36, { z: -12, cards: 1700, size: 0.4, twigs: 2, seed: k + 21, tone: k === 1 ? AUTUMN : GREEN });
  }
}
