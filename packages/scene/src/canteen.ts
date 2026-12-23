import type { Builder } from './builder.ts';
import { BELOW, CANTEEN, CONSOLE_BELOW, lockBelow, shellBelow, stool, volumeBelow } from './below.ts';
import { cable, hinge, pull, vent } from './fittings.ts';
import type { MaterialName } from './palette.ts';
import { cushion, mug, plant } from './props.ts';
import { tube } from './ruin.ts';
import { consoleDesk, lamp } from './sorting.ts';
import { FIRE_DOOR, lobbyDoor, WELL } from './stairs.ts';

/** Room 7: the canteen on the ground floor. Heights in this file count from its floor, see CANTEEN.z. */
export const CANTEEN_VOLUME = volumeBelow(CANTEEN.z);
const { x0: X0, y1: Y1, h: H } = BELOW, turn = Math.PI / 2;
/** The split-flap board on the wall behind the counter. */
export const FLAPS = { x: 3.2, y: Y1 - 0.18, z: 2.16, w: 2.94, h: 0.84 };
/** The counter: its front, where the guests stand, and its two ends. */
export const BAR = { x0: 1.6, x1: 4.8, y: -7.6, d: 0.62, h: 1.04 };
/** The door on the other side of the room leads into the lobby. */
export const LOBBY_EXIT = { x: 6.2, y: Y1 };
export const BENCH = { y: -9.1, w: 2.64 };
const TABLES: [number, number][] = [[0.2, -9.72], [0.2, -8.48], [5.75, -9.75]];

export const buildCanteen = (b: Builder) => b.in([0, 0, CANTEEN.z], 0, () => {
  shellBelow(b, 'parquet', ['plasterWarm', 'matTeal', 'brickWhite'], 'benchWood');
  b.plane('wall', [3.2, -8.9, H], [8.06, 6.26], true);
  for (const [x, y] of [[1.9, -10.7], [4.6, -10.7], [2.1, -8.3], [4.5, -8.3]]) {
    lamp(b, x, y, 1.2, 0, H);
    if (b.baking) for (const s of [-1, 1]) b.plane('bakeSpot', [x, y + s * 0.15, H - 0.34], [1.1, 0.045]);
  }
  lockBelow(b, 'canteenLock', 'plasticWhite');
  counter(b);
  machine(b);
  till(b);
  cake(b);
  backBar(b);
  board(b);
  fridge(b);
  bench(b);
  for (const [x, y] of TABLES) { table(b, x, y); pendant(b, x, y); }
  stool(b, 0.86, -9.74, 'inkYellow', 'stairSteel', 0.2);
  stool(b, 0.88, -8.44, 'inkYellow', 'stairSteel', 0.7);
  stool(b, 5.08, -9.78, 'inkYellow', 'stairSteel', 0.4);
  stool(b, 6.42, -9.7, 'inkYellow', 'stairSteel', 0.1);
  b.item('console', () => consoleDesk(b, CONSOLE_BELOW.canteen, { id: 'canteenConsole', anchor: 'console', paint: 'coral', cup: 'inkYellow' }));
  plant(b, 6.75, -11.5, 0, { h: 1.35, s: 1.15, n: 17 });
  exit(b);
  b.anchor('robot', [4.35, -8.7, 0]);
});

/** Lamp of pressed metal over a table. */
function pendant(b: Builder, x: number, y: number, z = 1.86) {
  b.cyl('brass', [x, y, H - 0.012], 0.045, 0.024, { segs: 28 });
  b.cyl('cable', [x, y, (z + 0.2 + H) / 2], 0.004, H - z - 0.2, { segs: 8 });
  b.lathe('coral', [x, y, z], [[0.026, 0.205], [0.034, 0.19], [0.05, 0.165], [0.13, 0.1], [0.175, 0.035], [0.182, 0], [0.179, 0.001], [0.17, 0.036], [0.126, 0.096], [0.03, 0.16]], 48);
  b.lathe('brass', [x, y, z], [[0.178, -0.003], [0.185, -0.002], [0.186, 0.006], [0.181, 0.009]], 48);
  b.sphere('bulbWarm', [x, y, z + 0.055], 0.036, [1, 1, 1], 16);
  if (b.baking) b.plane('bakeLamp', [x, y, z - 0.02], [0.3, 0.3], true);
}

/** Round top of oak on one foot. */
function table(b: Builder, x: number, y: number) {
  b.item('bistro', () => {
    b.lathe('oak', [x, y, 0], [[0, 0.708], [0.33, 0.708], [0.358, 0.716], [0.366, 0.728], [0.364, 0.738], [0.358, 0.742], [0, 0.742]], 64);
    b.lathe('stairSteel', [x, y, 0], [[0, 0], [0.226, 0], [0.23, 0.005], [0.226, 0.012], [0.12, 0.022], [0.05, 0.04], [0.03, 0.07], [0.026, 0.3], [0.026, 0.62], [0.045, 0.68], [0.15, 0.697], [0.15, 0.708], [0, 0.708]], 40);
  });
  b.solid([x, y, 0.37], [0.6, 0.6, 0.74]);
  // Sugar and a holder with napkins.
  b.lathe('ceramic', [x + 0.1, y + 0.13, 0.7422], [[0, 0], [0.036, 0], [0.04, 0.006], [0.04, 0.07], [0.036, 0.078], [0.012, 0.084], [0, 0.084]], 28);
  b.box('chrome', [x - 0.08, y + 0.16, 0.747], [0.12, 0.07, 0.01], { bevel: 0.002 });
  b.box('paper', [x - 0.08, y + 0.16, 0.801], [0.1, 0.036, 0.098], { bevel: 0.001 });
  for (const s of [-1, 1]) b.box('chrome', [x - 0.08, y + 0.16 + s * 0.023, 0.785], [0.11, 0.004, 0.066], { bevel: 0.0015 });
}

/** Front of upright oak strips, a pale top, and a brass rail for the feet. */
function counter(b: Builder) {
  const { x0, x1, y, d, h } = BAR, x = (x0 + x1) / 2, w = x1 - x0, mid = y + d / 2;
  b.item('counter', () => {
    b.box('stairSteel', [x, mid + 0.03, 0.05], [w - 0.1, d - 0.12, 0.1], { bevel: 0.003 });
    b.box('benchWood', [x, mid + 0.012, (h + 0.06) / 2], [w - 0.02, d - 0.024, h - 0.14], { bevel: 0.003 });
    const n = 44;
    for (let k = 0; k < n; k++) b.box('oak', [x0 + 0.03 + (k * (w - 0.06)) / (n - 1), y + 0.012, (h + 0.06) / 2], [((w - 0.06) / (n - 1)) * 0.62, 0.03, h - 0.15], { bevel: 0.004 });
    b.box('laminate', [x, mid - 0.02, h - 0.02], [w + 0.08, d + 0.1, 0.04], { round: 0.012 });
    b.cyl('brass', [x, y - 0.12, 0.17], 0.019, w - 0.1, { segs: 20, rot: [0, turn, 0] });
    for (const s of [-1, 1]) b.sphere('brass', [x + s * (w / 2 - 0.05), y - 0.12, 0.17], 0.026, [1, 1, 1], 18);
    for (let k = 0; k < 4; k++) { const px = x0 + 0.25 + (k * (w - 0.5)) / 3; tube(b, 'brass', [[px, y - 0.12, 0.17], [px, y - 0.12, 0.09], [px, y - 0.09, 0.06], [px, y, 0.055]], 0.011, b.segs(12, 6)); }
    b.solid([x, mid - 0.03, h / 2], [w + 0.06, d + 0.16, h]);
  });
}

/** Coffee machine of polished steel; its front looks to the guests, the cups stand warm on top. */
function machine(b: Builder) {
  const x = 4.1, y = BAR.y + 0.33, z = BAR.h, w = 0.78, d = 0.42;
  b.item('machine', () => {
    for (const s of [-1, 1]) for (const e of [-1, 1]) b.cyl('rubber', [x + s * (w / 2 - 0.05), y + e * (d / 2 - 0.05), z + 0.013], 0.02, 0.025, { segs: 18 });
    b.box('brushed', [x, y, z + 0.06], [w, d, 0.07], { round: 0.012 });
    b.box('brushed', [x, y - 0.09, z + 0.27], [w - 0.03, d - 0.2, 0.36], { round: 0.016 });
    b.box('coral', [x, y - 0.2, z + 0.3], [w - 0.12, 0.018, 0.2], { round: 0.007 });
    b.box('chrome', [x, y - 0.211, z + 0.3], [0.2, 0.006, 0.03], { bevel: 0.002 });
    b.box('brushed', [x, y + 0.02, z + 0.42], [w, d - 0.02, 0.075], { round: 0.014 });
    b.box('stairSteel', [x, y + 0.13, z + 0.097], [w - 0.1, 0.13, 0.004], { bevel: 0 });
    // Two groups with their handles towards the barista.
    for (const s of [-1, 1]) {
      b.cyl('chrome', [x + s * 0.19, y + 0.09, z + 0.345], 0.036, 0.075, { segs: 28 });
      b.cyl('chrome', [x + s * 0.19, y + 0.09, z + 0.29], 0.032, 0.036, { segs: 28 });
      b.cyl('plastic', [x + s * 0.19, y + 0.19, z + 0.288], 0.013, 0.13, { segs: 16, rot: [turn, 0, 0] });
      tube(b, 'chrome', [[x + s * 0.34, y + 0.12, z + 0.38], [x + s * 0.35, y + 0.17, z + 0.36], [x + s * 0.345, y + 0.18, z + 0.24], [x + s * 0.33, y + 0.17, z + 0.15]], 0.005, b.segs(10, 5));
    }
    // A rail around the warm shelf.
    b.trim(() => { for (const e of [-1, 1]) b.cyl('chrome', [x, y + 0.02 + e * 0.18, z + 0.5], 0.005, w - 0.06, { segs: 10, rot: [0, turn, 0] }); for (const s of [-1, 1]) for (const e of [-1, 1]) b.cyl('chrome', [x + s * (w / 2 - 0.04), y + 0.02 + e * 0.18, z + 0.478], 0.005, 0.045, { segs: 10 }); });
  });
  for (let k = 0; k < 10; k++) mug(b, x - 0.3 + (k % 5) * 0.145, y - 0.06 + Math.floor(k / 5) * 0.15, z + 0.4595, (['ceramic', 'coral', 'ceramic', 'inkYellow', 'ceramicBlue'] as const)[(k * 3) % 5], k * 0.9 + 0.4, false);
}

/** An old cash register: a brass drum, round keys, and a flag that has stuck. */
function till(b: Builder) {
  const x = 2.12, y = BAR.y + 0.32, z = BAR.h;
  b.item('till', () => {
    b.box('benchWood', [x, y, z + 0.045], [0.42, 0.38, 0.09], { round: 0.008 });
    b.box('brass', [x, y + 0.192, z + 0.045], [0.1, 0.006, 0.026], { bevel: 0.002 });
    b.box('brass', [x, y - 0.06, z + 0.2], [0.38, 0.2, 0.22], { round: 0.03, steps: 4 });
    b.pose([x, y + 0.09, z + 0.15], [-0.6, 0, 0], () => {
      b.box('stairSteel', [0, 0, 0], [0.36, 0.15, 0.03], { bevel: 0.005 });
      b.trim(() => { for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) { b.cyl('chrome', [-0.144 + i * 0.048, -0.045 + j * 0.045, 0.022], 0.005, 0.02, { segs: 8 }); b.cyl(j === 2 && i > 4 ? 'coral' : 'ceramic', [-0.144 + i * 0.048, -0.045 + j * 0.045, 0.034], 0.0155, 0.007, { segs: 20 }); } });
    });
    b.box('brass', [x, y - 0.07, z + 0.37], [0.34, 0.09, 0.13], { round: 0.02, steps: 3 });
    for (const s of [-1, 1]) b.box('paper', [x, y - 0.07 + s * 0.0455, z + 0.375], [0.27, 0.003, 0.075], { bevel: 0 });
    b.trim(() => { for (const s of [-1, 1]) for (let k = 0; k < 3; k++) b.box('drumRed', [x - 0.075 + k * 0.075, y - 0.07 + s * 0.0475, z + 0.375], [0.035, 0.002, 0.05], { bevel: 0 }); });
  });
}

/** A cake under glass, with one slice gone. */
function cake(b: Builder) {
  const x = 3.1, y = BAR.y + 0.3, z = BAR.h;
  b.item('cake', () => {
    b.lathe('ceramic', [x, y, z], [[0, 0], [0.075, 0], [0.078, 0.006], [0.03, 0.03], [0.024, 0.08], [0.05, 0.098], [0.17, 0.104], [0.176, 0.11], [0.172, 0.115], [0, 0.115]], 48);
    // Layers as open fans, so that the gap shows the filling.
    const ring = (m: MaterialName, r: number, low: number, high: number) => {
      const n = b.segs(40, 14), from = 0.5, to = 2 * Math.PI - 0.12, pos: number[] = [], uv: number[] = [], idx: number[] = [], put = (px: number, py: number, pz: number) => { pos.push(px, py, pz); uv.push(px, py + pz); return pos.length / 3 - 1; };
      for (const top of [true, false]) { const pz = top ? high : low, c = put(0, 0, pz), first = pos.length / 3; for (let i = 0; i <= n; i++) { const a = from + ((to - from) * i) / n; put(r * Math.cos(a), r * Math.sin(a), pz); if (i) idx.push(...(top ? [c, first + i - 1, first + i] : [c, first + i, first + i - 1])); } }
      for (let i = 0; i < n; i++) { const [a, c] = [i, i + 1].map((k) => from + ((to - from) * k) / n), q = [[a, low], [c, low], [c, high], [a, high]].map(([t, h]) => put(r * Math.cos(t), r * Math.sin(t), h)); idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
      for (const [a, s] of [[from, 1], [to, -1]] as const) { const q = [[0, low], [r, low], [r, high], [0, high]].map(([t, h]) => put(t * Math.cos(a), t * Math.sin(a), h)); idx.push(...(s > 0 ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]])); }
      b.mesh(m, pos, uv, idx, [x, y, z + 0.1152]);
    };
    ring('cork', 0.115, 0, 0.03); ring('ceramic', 0.117, 0.03, 0.037); ring('cork', 0.115, 0.037, 0.066); ring('coral', 0.119, 0.066, 0.08);
    b.trim(() => { for (let k = 0; k < 7; k++) { const a = 0.75 + k * 0.78; b.sphere('drumRed', [x + 0.088 * Math.cos(a), y + 0.088 * Math.sin(a), z + 0.204], 0.0115, [1, 1, 1], 14); } });
    b.lathe('glass', [x, y, z + 0.1155], [[0.15, 0], [0.15, 0.11], [0.14, 0.142], [0.11, 0.166], [0.06, 0.18], [0.01, 0.184]], 48);
    b.lathe('chrome', [x, y, z + 0.298], [[0, 0], [0.012, 0], [0.008, 0.012], [0.018, 0.024], [0.014, 0.037], [0, 0.04]], 24);
  });
  // Straws in a glass beside it.
  b.lathe('tubeGlass', [x - 0.42, y + 0.02, z + 0.0005], [[0, 0], [0.034, 0], [0.036, 0.004], [0.042, 0.13], [0.04, 0.13], [0.034, 0.008], [0, 0.007]], 32);
  for (let k = 0; k < 9; k++) { const a = k * 0.7; b.cyl((['coral', 'plasticWhite', 'inkYellow', 'inkCyan'] as const)[k % 4], [x - 0.42 + 0.019 * Math.cos(a), y + 0.02 + 0.019 * Math.sin(a), z + 0.118], 0.0032, 0.21, { segs: 8, rot: [-0.09 * Math.sin(a), 0.09 * Math.cos(a), 0] }); }
}

/** Low cupboards along the brick, and one long shelf under the board. */
function backBar(b: Builder) {
  const x = 3.2, w = 3.2, d = 0.42, y = Y1 - d / 2 - 0.014, h = 0.9;
  b.item('cupboards', () => {
    b.box('stairSteel', [x, y + 0.02, 0.05], [w - 0.06, d - 0.08, 0.1], { bevel: 0.003 });
    b.box('matTeal', [x, y + 0.008, 0.48], [w, d - 0.016, 0.76], { bevel: 0.003 });
    b.box('oak', [x, y - 0.01, h - 0.02], [w + 0.03, d + 0.02, 0.04], { bevel: 0.006 });
    for (let k = 0; k < 6; k++) {
      const cx = x - w / 2 + (w / 6) * (k + 0.5);
      b.box('matTeal', [cx, y - d / 2 + 0.006, 0.48], [w / 6 - 0.008, 0.018, 0.74], { bevel: 0.004 });
      pull(b, [cx + (k % 2 ? -1 : 1) * (w / 12 - 0.05), y - d / 2 - 0.003, 0.7], 0.12, { upright: true, m: 'brass' });
    }
    b.solid([x, y, h / 2], [w, d, h]);
  });
  b.box('oak', [x, Y1 - 0.13, 1.36], [w, 0.24, 0.032], { bevel: 0.005 });
  for (const s of [-1, 0, 1]) { b.box('brass', [x + s * (w / 2 - 0.2), Y1 - 0.11, 1.337], [0.024, 0.2, 0.012], { bevel: 0.002 }); b.box('brass', [x + s * (w / 2 - 0.2), Y1 - 0.008, 1.27], [0.024, 0.014, 0.14], { bevel: 0.002 }); }
  for (let k = 0; k < 12; k++) {
    const at = x - w / 2 + 0.16 + k * 0.262, m = (['coral', 'ceramic', 'inkYellow', 'ceramicBlue'] as const)[(k * 5 + 2) % 4];
    if (k % 3 === 1) {
      // Jars with beans, tea and sugar.
      b.lathe('tubeGlass', [at, Y1 - 0.13, 1.3765], [[0, 0], [0.056, 0], [0.06, 0.006], [0.06, 0.13], [0.05, 0.145]], 36);
      b.cyl((['coffee', 'enamelGreen', 'ceramic', 'cork'] as const)[Math.floor(k / 3)], [at, Y1 - 0.13, 1.427], 0.0565, 0.095, { segs: 32 });
      b.cyl('cork', [at, Y1 - 0.13, 1.534], 0.05, 0.028, { segs: 32 });
    } else mug(b, at, Y1 - 0.14, 1.3765, m, k * 1.7, false);
  }
  // Plates in two stacks and a tray that leans on the wall.
  for (const [px, n, m] of [[2.15, 9, 'ceramic'], [2.5, 6, 'inkYellow']] as const) for (let k = 0; k < n; k++) b.lathe(m, [px, Y1 - 0.24, h + 0.001 + k * 0.011], [[0, 0], [0.065, 0], [0.075, 0.004], [0.115, 0.016], [0.118, 0.019], [0.112, 0.019], [0.072, 0.008], [0, 0.007]], 40);
  b.pose([3.35, Y1 - 0.075, h + 0.158], [turn + 0.2, 0, 0], () => b.lathe('chrome', [0, 0, 0], [[0, 0], [0.14, 0], [0.152, 0.008], [0.156, 0.012], [0.15, 0.012], [0.138, 0.004], [0, 0.004]], 56));
}

/** The board: a black case that holds the rows of flaps, and three lamps on a small box beside it. */
function board(b: Builder) {
  const { x, y, z, w, h } = FLAPS;
  b.box('anthracite', [x, (y + Y1) / 2 + 0.006, z], [w + 0.1, Y1 - y - 0.014, h + 0.1], { round: 0.012 });
  for (const s of [-1, 1]) { b.box('brass', [x + s * (w / 2 + 0.022), y + 0.003, z], [0.03, 0.02, h + 0.074], { bevel: 0.004 }); b.box('brass', [x, y + 0.003, z + s * (h / 2 + 0.022)], [w + 0.014, 0.02, 0.03], { bevel: 0.004 }); }
  b.label('canteenBoard', [x, y - 0.0015, z], [w, h]);
  b.trim(() => { for (const s of [-1, 1]) b.in([x + s * (w / 2 + 0.05), y + 0.08, z], (s * Math.PI) / 2, () => vent(b, 'anthracite', [0, 0, -0.1], 0.1, 8)); });
  b.box('anthracite', [x + w / 2 + 0.13, y + 0.1, z], [0.1, 0.1, 0.32], { bevel: 0.01 });
  for (let i = 0; i < 3; i++) b.lathe('brass', [x + w / 2 + 0.13, y + 0.05, z + 0.09 - i * 0.09], [[0.038, 0], [0.038, 0.006], [0.031, 0.012], [0.029, 0.002]], 28, [turn, 0, 0]);
  cable(b, [[x + w / 2 + 0.13, Y1 - 0.02, z + 0.15], [x + w / 2 + 0.13, Y1 - 0.02, H]], 0.005);
  // Light from above on the brick; only the baker sees it.
  if (b.baking) b.plane('bakeSpot', [x, Y1 - 0.5, H - 0.12], [w, 0.05], true);
  b.anchor('board', [x, y, z]);
  b.anchor('signal', [x + w / 2 + 0.13, y + 0.047, z]);
}

/** A tall fridge with a glass door and rows of lemonade. */
function fridge(b: Builder) {
  const x = 0.42, y = Y1 - 0.34, w = 0.74, d = 0.6, h = 1.92, front = y - d / 2;
  b.item('fridge', () => {
    for (const s of [-1, 1]) b.box('coral', [x + s * (w / 2 - 0.022), y, h / 2 + 0.03], [0.044, d, h - 0.06], { round: 0.012 });
    b.box('coral', [x, y, h - 0.09], [w - 0.06, d - 0.004, 0.18], { bevel: 0.004 });
    b.box('coral', [x, y, 0.14], [w - 0.06, d - 0.01, 0.2], { bevel: 0.004 });
    b.box('plasticWhite', [x, y + d / 2 - 0.02, 1], [w - 0.08, 0.03, 1.6], { bevel: 0 });
    b.in([x, front + 0.004, 0.14], 0, () => vent(b, 'coral', [0, 0, -0.05], 0.46, 5));
    b.plane('panel', [x, front + 0.12, h - 0.1815], [w - 0.16, 0.05], true);
    if (b.baking) b.plane('bakeSpot', [x, front + 0.12, h - 0.19], [w - 0.16, 0.03], true);
    for (const [j, z] of [0.27, 0.66, 1.05, 1.42].entries()) {
      b.box('chrome', [x, y + 0.01, z], [w - 0.1, d - 0.12, 0.008], { bevel: 0.001 });
      for (let i = 0; i < 6; i++) for (let r = 0; r < 2; r++) {
        const px = x - 0.25 + i * 0.1, py = front + 0.14 + r * 0.13, m = (['inkYellow', 'enamelAmber', 'coral', 'enamelGreen'] as const)[(j + Math.floor(i / 2)) % 4], tall = j === 3 ? 0.17 : 0.24;
        if ((i * 7 + j * 5 + r) % 11 === 3) continue;
        b.lathe(m, [px, py, z + 0.0045], [[0, 0.001], [0.027, 0], [0.03, 0.005], [0.03, tall * 0.55], [0.024, tall * 0.7], [0.0125, tall * 0.84], [0.0125, tall * 0.97]], 24);
        b.cyl('plasticWhite', [px, py, z + 0.0045 + tall * 0.33], 0.0306, tall * 0.26, { segs: 24 });
        b.cyl('chrome', [px, py, z + 0.0045 + tall * 0.985], 0.015, 0.009, { segs: 20 });
      }
    }
    // The door, its frame and the long handle.
    for (const s of [-1, 1]) { b.box('chrome', [x + s * (w / 2 - 0.022), front - 0.016, 0.99], [0.044, 0.03, 1.5], { bevel: 0.004 }); b.box('chrome', [x, front - 0.016, 0.99 + s * 0.728], [w - 0.086, 0.03, 0.044], { bevel: 0.004 }); }
    b.box('glass', [x, front - 0.014, 0.99], [w - 0.086, 0.008, 1.412], { bevel: 0 });
    pull(b, [x + w / 2 - 0.022, front - 0.031, 1.05], 0.5, { upright: true, m: 'chrome' });
    for (const z of [0.32, 1.66]) hinge(b, [x - w / 2 + 0.022, front - 0.031, z], 'chrome');
    b.solid([x, y - 0.02, h / 2], [w, d + 0.04, h]);
  });
}

/** Upholstered bench along the teal wall, with the menu on a slate above it. */
function bench(b: Builder) {
  const { y, w } = BENCH;
  b.in([X0, y, 0], turn, () => {
    b.item('bench', () => {
      b.box('stairSteel', [0, -0.26, 0.04], [w - 0.1, 0.36, 0.08], { bevel: 0.003 });
      b.box('benchWood', [0, -0.255, 0.225], [w, 0.45, 0.29], { bevel: 0.006 });
      b.box('benchWood', [0, -0.03, 0.62], [w, 0.03, 0.8], { bevel: 0.006 });
      b.box('oak', [0, -0.05, 1.035], [w + 0.04, 0.09, 0.03], { bevel: 0.006 });
      for (let k = 0; k < 4; k++) {
        const x = -w / 2 + (w / 4) * (k + 0.5), cw = w / 4 - 0.008;
        cushion(b, 'coral', [x, -0.275, 0.42], [cw, 0.44, 0.11], (u, v) => -0.008 * Math.exp(-(u * u + v * v) * 3), [0, 0, 0], { n: 12, corner: 8, edge: 8 });
        cushion(b, 'coral', [x, -0.105, 0.735], [cw, 0.5, 0.11], (u, v) => -0.006 * Math.exp(-(u * u + v * v) * 3), [turn - 0.08, 0, 0], { n: 12, corner: 8, edge: 8 });
        b.trim(() => { for (const s of [-1, 1]) b.cyl('coral', [x + s * cw * 0.2, -0.166, 0.75], 0.012, 0.006, { segs: 14, rot: [turn, 0, 0] }); });
      }
      b.solid([0, -0.25, 0.3], [w, 0.5, 0.6]);
    });
    // Slate in a frame of oak, with a ledge for the chalk.
    const z = 1.72, bw = 1.5, bh = 0.86;
    b.box('signPlate', [0, -0.012, z], [bw, 0.02, bh], { bevel: 0 });
    b.label('canteenMenu', [0, -0.0235, z], [bw, bh]);
    for (const s of [-1, 1]) { b.box('oak', [s * (bw / 2 + 0.02), -0.017, z], [0.045, 0.032, bh + 0.085], { bevel: 0.005 }); b.box('oak', [0, -0.017, z + s * (bh / 2 + 0.02)], [bw - 0.004, 0.032, 0.045], { bevel: 0.005 }); }
    b.box('oak', [0, -0.06, z - bh / 2 - 0.036], [0.5, 0.075, 0.014], { bevel: 0.003 });
    for (const [k, m] of (['ceramic', 'coral', 'inkYellow'] as const).entries()) b.cyl(m, [-0.12 + k * 0.1, -0.062, z - bh / 2 - 0.0235], 0.0055, 0.06, { segs: 12, rot: [0.2 * k, turn, 0] });
    b.anchor('menu', [0, -0.03, z]);
  });
}

/** Door to the lobby with a green sign, like the doors of the stairwell. */
function exit(b: Builder) {
  const { x, y } = LOBBY_EXIT;
  b.in([x - FIRE_DOOR.x, y - WELL.y1, 0], 0, () => lobbyDoor(b, 0));
  b.box('signPlate', [x, y - 0.018, 2.42], [0.48, 0.036, 0.2], { bevel: 0.004 });
  b.label('exit', [x, y - 0.0375, 2.42], [0.42, 0.17]);
  if (b.baking) b.wall('bakeGreen', [x, y - 0.045, 2.42], [0.42, 0.17]);
  b.anchor('exit', [x, y - 0.1, 1.1]);
}
