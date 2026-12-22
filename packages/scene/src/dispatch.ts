import type { Builder, V3 } from './builder.ts';
import { BELOW, CONSOLE_BELOW, DISPATCH, lockBelow, shellBelow, stool, volumeBelow } from './below.ts';
import { around, cable, hinge, print, pull, screws, vent } from './fittings.ts';
import type { MaterialName } from './palette.ts';
import { plant } from './props.ts';
import { sag, tube } from './ruin.ts';
import { consoleDesk } from './sorting.ts';

/** Room 5: the night desk of a pneumatic post. Heights in this file count from its floor, see DISPATCH.z. */
export const DISPATCH_VOLUME = volumeBelow(DISPATCH.z);
/** The three stations on the north wall: green, amber, blue, marked by a disc, a diamond and a square. */
export const STATION = { x: [2.9, 4.3, 5.7], y: -6.092, w: 0.9, d: 0.5, h: 1.72, /** Felt floor of the basket. */ floor: 0.755 };
export const STATION_PAINT = ['enamelGreen', 'enamelAmber', 'enamelBlue'] as const;
export const SENDER = { x: [2.9, 3.36, 3.82], y: -11.84, z: 1.18 };
/** Where carriers fall that a station sends back. */
export const TRAY = { x: 5.12, y: -8.5, z: 0.925, w: 0.46, d: 0.4 };
export const CARRIER = { r: 0.043, l: 0.2 };
export const COUNTER = { x: 4.3, y: BELOW.y1 - 0.2, z: 2.5, w: 1.6, h: 0.45 };

const { x0: X0, y0: Y0, y1: Y1, h: H } = BELOW, R = 0.062, HIGH = 2.66, LOW = 2.44, FORK = TRAY.y, TOP = STATION.h + 0.112;

/** Corners of the three lanes, from the desk that sends to the stations. */
const CORNERS: V3[][] = [
  [[SENDER.x[0], SENDER.y, SENDER.z], [SENDER.x[0], SENDER.y, HIGH], [STATION.x[0], STATION.y, HIGH], [STATION.x[0], STATION.y, 1.2]],
  [[SENDER.x[1], SENDER.y, SENDER.z], [SENDER.x[1], SENDER.y, HIGH], [SENDER.x[1], STATION.y, HIGH], [SENDER.x[1], STATION.y, 2.08], [STATION.x[1], STATION.y, 2.08], [STATION.x[1], STATION.y, 1.2]],
  [[SENDER.x[2], SENDER.y, SENDER.z], [SENDER.x[2], SENDER.y, HIGH], [SENDER.x[2], -10.75, HIGH], [STATION.x[2], -10.75, HIGH], [STATION.x[2], STATION.y, HIGH], [STATION.x[2], STATION.y, 1.2]],
];
/** Rounds the corners of a tube. Pairs of points with nothing between them are its straight pieces. */
function bent(pts: V3[], r = 0.17, n = 7): V3[] {
  const out: V3[] = [pts[0]], to = (p: V3, q: V3): V3 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), k = Math.min(r, l / 2) / l; return p.map((v, i) => v + (q[i] - v) * k) as V3; };
  for (let i = 1; i < pts.length - 1; i++) {
    const a = to(pts[i], pts[i - 1]), c = to(pts[i], pts[i + 1]);
    for (let k = 0; k <= n; k++) { const t = k / n; out.push([0, 1, 2].map((j) => a[j] * (1 - t) ** 2 + 2 * pts[i][j] * t * (1 - t) + c[j] * t * t) as V3); }
  }
  return [...out, pts.at(-1)!];
}
/** Way of a carrier to a station, and the way back from there into the tray. */
export const laneOut = (lane: number): V3[] => bent(CORNERS[lane]);
export const laneBack = (lane: number): V3[] => { const x = lane === 1 ? SENDER.x[1] : STATION.x[lane]; return bent([...CORNERS[lane].slice(-(lane === 1 ? 4 : 2)).reverse(), [x, FORK, HIGH], [x, FORK, LOW], [TRAY.x, FORK, LOW], [TRAY.x, FORK, 1.2]], 0.1, 4); };

export const buildDispatch = (b: Builder) => b.in([0, 0, DISPATCH.z], 0, () => {
  shellBelow(b, 'checker', ['plasterWarm', 'plasterWarm', 'plasterWarm'], 'panelGreen');
  panelling(b);
  lockBelow(b, 'dispatchLock', 'panelGreen');
  for (const k of [0, 1, 2]) station(b, k);
  counter(b);
  tubes(b);
  sender(b);
  blower(b);
  pigeonholes(b);
  b.item('console', () => consoleDesk(b, CONSOLE_BELOW.dispatch, { id: 'dispatchConsole', anchor: 'console', paint: 'panelGreen', cup: 'ceramicBlue' }));
  sortingDesk(b);
  stool(b, 3.75, -9.52, 'leather', 'stairSteel', 0.4);
  stool(b, 4.72, -9.6, 'leather', 'stairSteel', 0.9);
  carrierRack(b);
  corner(b);
  lamps(b);
  b.anchor('stations', [STATION.x[1], STATION.y - STATION.d / 2, 1.2]);
  b.anchor('robot', [0.1, -6.7, 0]);
});

/** Painted boards up to the height of the hip with a brass rail, and beams under the ceiling. */
function panelling(b: Builder) {
  const z = 0.62, h = 1.0, top = z + h / 2;
  const run = (at: V3, length: number, yaw: number) => b.in(at, yaw, () => {
    b.box('panelGreen', [0, -0.006, z], [length, 0.012, h], { bevel: 0 });
    b.box('panelGreen', [0, -0.018, top + 0.012], [length, 0.036, 0.03], { bevel: 0.006 });
    b.box('brass', [0, -0.012, top + 0.035], [length, 0.012, 0.012], { bevel: 0.003 });
    b.trim(() => { const n = Math.round(length / 0.42); for (let k = 0; k <= n; k++) b.box('panelGreen', [-length / 2 + 0.03 + (k * (length - 0.06)) / n, -0.0155, z], [0.05, 0.009, h - 0.02], { bevel: 0.003 }); });
  });
  run([0.8 + 0.06 + 3.17, Y0, 0], 6.34, Math.PI);
  run([-0.53, Y0, 0], 0.54, Math.PI);
  run([X0, -8.9, 0], 6.2, Math.PI / 2);
  run([3.2, Y1, 0], 8, 0);
  b.plane('plasterWarm', [3.2, -8.9, H], [8.06, 6.26], true);
  for (const y of [-11.3, -9.7, -7.25]) b.box('benchWood', [3.2, y, H - 0.065], [7.86, 0.17, 0.13], { bevel: 0.008 });
}

function station(b: Builder, k: number) {
  const { y, w, d, h, floor } = STATION, x = STATION.x[k], paint = STATION_PAINT[k], front = -d / 2;
  b.item('station', () => b.in([x, y, 0], 0, () => {
    b.box('stairSteel', [0, 0.01, 0.04], [w - 0.06, d - 0.06, 0.08], { bevel: 0.004 });
    b.box('panelGreen', [0, 0, 0.4], [w, d, 0.64], { bevel: 0.012 });
    b.box('panelGreen', [0, 0, h - 0.13], [w, d, 0.26], { bevel: 0.012 });
    for (const s of [-1, 1]) b.box('panelGreen', [s * (w / 2 - 0.035), 0, 1.09], [0.07, d, 0.75], { bevel: 0.003 });
    b.box('panelGreen', [0, d / 2 - 0.015, 1.09], [w - 0.13, 0.03, 0.75], { bevel: 0 });
    // The mouth of the station: a band of coloured enamel around it, a felt basket with a brass lip, and the end of the tube.
    for (const s of [-1, 1]) b.box(paint, [s * (w / 2 - 0.045), front - 0.007, 1.09], [0.075, 0.02, 0.9], { round: 0.008 });
    for (const z of [0.68, 1.5]) b.box(paint, [0, front - 0.007, z], [w - 0.17, 0.02, 0.075], { round: 0.008 });
    b.box('felt', [0, -0.012, floor - 0.012], [w - 0.15, d - 0.05, 0.024], { bevel: 0.002 });
    b.box('brass', [0, front + 0.012, floor + 0.035], [w - 0.142, 0.012, 0.09], { bevel: 0.004 });
    b.lathe('brass', [0, 0, 1.2], [[0.064, 0.27], [0.064, 0.05], [0.085, 0], [0.092, 0.002], [0.071, 0.054], [0.071, 0.27]], 36);
    // A lamp under the lintel shows what lies in the basket.
    b.box('stairSteel', [0, front + 0.035, h - 0.272], [w - 0.2, 0.05, 0.024], { bevel: 0.003 });
    b.box('bulbWarm', [0, front + 0.035, h - 0.2855], [w - 0.24, 0.022, 0.004], { bevel: 0 });
    if (b.baking) b.plane('bakeLamp', [0, front + 0.06, h - 0.3], [w - 0.24, 0.07], true);
    // Collar on top, where the tube comes in.
    b.lathe(paint, [0, 0, h], [[0.13, 0], [0.13, 0.02], [0.105, 0.026], [0.1, 0.08], [0.088, 0.094], [R + 0.004, 0.096]], 40);
    b.lathe('brass', [0, 0, h + 0.092], [[0.09, 0], [0.09, 0.012], [R + 0.003, 0.016]], 36);
    // The sign stands in a brass frame, and beside it the lamp.
    b.box('brass', [-0.05, front - 0.006, h - 0.115], [0.63, 0.012, 0.17], { bevel: 0.004 });
    b.label(`station${k + 1}`, [-0.05, front - 0.0125, h - 0.115], [0.6, 0.14]);
    b.lathe('brass', [0.35, front, h - 0.115], [[0.034, 0], [0.034, 0.008], [0.028, 0.012], [0.026, 0.004]], 28, [Math.PI / 2, 0, 0]);
    // Door below with the mark of the station and as many studs as its number.
    b.box('panelGreen', [0, front - 0.004, 0.36], [w - 0.12, 0.014, 0.48], { bevel: 0.004 });
    const mark = { bevel: 0.004, rot: [0, k === 1 ? Math.PI / 4 : 0, 0] as V3 }, my = front - 0.016;
    if (k === 0) { b.cyl('brass', [0, my, 0.39], 0.145, 0.012, { segs: 48, rot: [Math.PI / 2, 0, 0] }); b.cyl(paint, [0, my - 0.006, 0.39], 0.132, 0.01, { segs: 48, rot: [Math.PI / 2, 0, 0] }); }
    else { const s = k === 1 ? 0.205 : 0.24; b.box('brass', [0, my, 0.39], [s + 0.026, 0.012, s + 0.026], mark); b.box(paint, [0, my - 0.006, 0.39], [s, 0.01, s], mark); }
    for (let i = 0; i <= k; i++) b.lathe('brass', [(i - k / 2) * 0.06, my - 0.011, 0.39], [[0.02, 0], [0.018, 0.007], [0.01, 0.012], [0, 0.0135]], 20, [Math.PI / 2, 0, 0]);
    pull(b, [0.33, front - 0.011, 0.36], 0.14, { upright: true, m: 'brass' });
    for (const z of [0.2, 0.52]) hinge(b, [-w / 2 + 0.06, front - 0.004, z], 'brass');
    b.in([0, front, h - 0.13], 0, () => screws(b, around(w, 0.26, 0.02), { m: 'brass' }));
    b.in([w / 2, 0, 0.4], Math.PI / 2, () => vent(b, 'panelGreen', [0, 0, 0], 0.26, 7));
    b.in([-w / 2, 0, 0.4], -Math.PI / 2, () => vent(b, 'panelGreen', [0, 0, 0], 0.26, 7));
    b.solid([0, 0, (h + 0.1) / 2], [w, d, h + 0.1]);
  }));
}

/** Wide display in an old case over the stations, with a lamp on each side; the game lights the one that counts. */
function counter(b: Builder) {
  const { x, y, z, w, h } = COUNTER;
  b.box('panelGreen', [x, (y + Y1) / 2 + 0.014, z], [w + 0.1, Y1 - y - 0.03, h + 0.1], { bevel: 0.01 });
  for (const s of [-1, 1]) { b.box('brass', [x + s * (w / 2 + 0.018), y + 0.004, z], [0.032, 0.026, h + 0.07], { bevel: 0.005 }); b.box('brass', [x, y + 0.004, z + s * (h / 2 + 0.018)], [w + 0.005, 0.026, 0.032], { bevel: 0.005 }); }
  b.label('dispatchCounter', [x, y - 0.0015, z], [w, h]);
  b.trim(() => { for (const s of [-1, 1]) for (const e of [-1, 1]) b.lathe('brass', [x + s * (w / 2 + 0.018), y - 0.009, z + e * (h / 2 + 0.018)], [[0.011, 0], [0.01, 0.004], [0, 0.006]], 14, [Math.PI / 2, 0, 0]); });
  b.anchor('counter', [x, y, z]);
  // Three lamps on a brass arm beside it.
  b.box('panelGreen', [x + w / 2 + 0.115, y + 0.06, z], [0.1, 0.09, 0.3], { bevel: 0.01 });
  for (let i = 0; i < 3; i++) b.lathe('brass', [x + w / 2 + 0.115, y + 0.015, z + 0.09 - i * 0.09], [[0.038, 0], [0.038, 0.006], [0.031, 0.012], [0.029, 0.002]], 28, [Math.PI / 2, 0, 0]);
  b.anchor('signal', [x + w / 2 + 0.115, y + 0.012, z]);
}

/** A run of the post: glass where it is straight, brass where it bends, rings at every joint. */
function post(b: Builder, corners: V3[], bend = 0.17) {
  const pts = bent(corners, bend), ring = (p: V3, q: V3, half = 0.0225, over = 0.008) => { const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d), r = R + over; b.lathe('brass', p, [[R - 0.001, -half], [r, 0.003 - half], [r, half - 0.003], [R - 0.001, half]], 20, [0, Math.acos(d[2] / l), Math.atan2(d[1], d[0])]); };
  let arc: V3[] = [];
  const flush = () => { if (arc.length > 2) tube(b, 'brass', arc, R, b.segs(20, 8)); arc = []; };
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    if (!arc.length) arc.push(p);
    if (l < 0.13) { arc.push(q); continue; }
    flush();
    const n = Math.max(1, Math.round(l / 1.15)), on = (t: number): V3 => p.map((v, c) => v + (q[c] - v) * t) as V3;
    tube(b, 'tubeGlass', [p, q], R, b.segs(20, 8));
    for (let k = 0; k <= n; k++) {
      ring(on(k === 0 ? 0.03 / l : k === n ? 1 - 0.03 / l : k / n), q);
      // Hangers under the ceiling.
      const at = on((k + 0.5) / n);
      if (k < n && p[2] === q[2] && p[2] > 2.3) b.trim(() => { b.cyl('brass', [at[0], at[1], (at[2] + H) / 2 + R / 2], 0.004, H - at[2] - R, { segs: 8 }); ring(at, q, 0.01, 0.004); });
    }
  }
  flush();
}

function tubes(b: Builder) {
  for (const lane of CORNERS) post(b, [[lane[0][0], SENDER.y, SENDER.z + 0.022], ...lane.slice(1, -1), [lane.at(-1)![0], STATION.y, TOP]]);
  // What a station refuses falls through a fork into the lower tube and drops into the tray on the desk.
  for (const x of [STATION.x[0], SENDER.x[1], STATION.x[2]]) {
    b.box('panelGreen', [x, FORK, (HIGH + LOW) / 2], [0.17, 0.2, HIGH - LOW + 0.17], { bevel: 0.012 });
    b.trim(() => { for (const s of [-1, 1]) b.in([x, FORK + s * 0.1, (HIGH + LOW) / 2], s > 0 ? Math.PI : 0, () => { screws(b, around(0.17, 0.35, 0.018), { m: 'brass' }); b.box('brass', [0, -0.002, 0], [0.09, 0.004, 0.05], { bevel: 0.001 }); }); });
  }
  post(b, [[STATION.x[0] + 0.085, FORK, LOW], [TRAY.x, FORK, LOW], [TRAY.x, FORK, 1.36]]);
  post(b, [[STATION.x[2] - 0.085, FORK, LOW], [TRAY.x + 0.16, FORK, LOW]]);
  b.lathe('brass', [TRAY.x, FORK, 1.24], [[R + 0.004, 0.13], [R + 0.006, 0.06], [0.1, 0.004], [0.106, 0], [0.108, 0.004], [R + 0.014, 0.062], [R + 0.012, 0.13]], 36);
}

/** Cabinet with three ports from which the carriers leave. */
function sender(b: Builder) {
  const x = SENDER.x[1], w = 1.5, h = 1.08, y = Y0 + 0.262, d = 0.4, front = y + d / 2;
  b.item('sender', () => {
    b.box('stairSteel', [x, y, 0.04], [w - 0.06, d - 0.06, 0.08], { bevel: 0.004 });
    b.box('panelGreen', [x, y, 0.08 + (h - 0.08) / 2], [w, d, h - 0.08], { bevel: 0.012 });
    b.box('benchWood', [x, y + 0.01, h + 0.016], [w + 0.05, d + 0.04, 0.032], { bevel: 0.006 });
    SENDER.x.forEach((px, k) => {
      b.lathe(STATION_PAINT[k], [px, SENDER.y, h + 0.032], [[0.125, 0], [0.125, 0.018], [0.1, 0.024], [0.095, 0.06], [R + 0.004, 0.07]], 40);
      b.lathe('brass', [px, SENDER.y, h + 0.1], [[0.09, 0], [0.09, 0.012], [R + 0.003, 0.016]], 32);
      b.in([px, front, 0.55], Math.PI, () => {
        b.box('panelGreen', [0, -0.006, 0], [0.42, 0.014, 0.8], { bevel: 0.004 });
        b.box('brass', [0, -0.014, 0.28], [0.16, 0.004, 0.06], { bevel: 0.001 });
        b.box('paper', [0, -0.0165, 0.28], [0.14, 0.002, 0.045], { bevel: 0 });
        print(b, [[-0.05, 0.272, 0.1, 0.004], [-0.05, 0.283, 0.06, 0.004]], -0.0178);
        pull(b, [0.15, -0.013, 0.05], 0.13, { upright: true, m: 'brass' });
        for (const z of [-0.3, 0.3]) hinge(b, [-0.205, -0.004, z], 'brass');
        vent(b, 'panelGreen', [0, -0.013, -0.24], 0.24, 6);
      });
    });
    b.solid([x, y, h / 2], [w + 0.05, d + 0.04, h]);
  });
}

/** The machine that moves the air: a drum, its motor behind a guard, and a pipe to the cabinet. */
function blower(b: Builder) {
  const x = 5.35, y = Y0 + 0.44, z = 0.52, r = 0.27, side: V3 = [0, Math.PI / 2, 0];
  b.item('blower', () => {
    b.box('concrete', [x + 0.1, y, 0.05], [1.95, 0.72, 0.1], { bevel: 0.012 });
    for (const e of [-0.36, 0.36]) { b.box('stairSteel', [x + e, y, 0.185], [0.07, 0.5, 0.17], { bevel: 0.006 }); b.trim(() => { for (const s of [-1, 1]) b.cyl('steel', [x + e, y + s * 0.2, 0.278], 0.014, 0.016, { segs: 6 }); }); }
    b.cyl('panelGreen', [x, y, z], r, 0.9, { segs: 56, rot: side });
    for (const s of [-1, 1]) b.lathe('panelGreen', [x + s * 0.45, y, z], [[r, 0], [r * 0.94, 0.045], [r * 0.7, 0.085], [r * 0.3, 0.1], [0, 0.102]], 56, [0, (s * Math.PI) / 2, 0]);
    for (const e of [-0.44, -0.15, 0.15, 0.44]) b.cyl('brass', [x + e, y, z], r + 0.007, 0.03, { segs: 56, rot: side });
    b.trim(() => { for (const e of [-0.44, 0.44]) for (let k = 0; k < 14; k++) b.cyl('steel', [x + e, y + (r + 0.004) * Math.cos(k * 0.449), z + (r + 0.004) * Math.sin(k * 0.449)], 0.0085, 0.038, { segs: 6, rot: side }); });
    // Motor with cooling fins.
    b.cyl('stairSteel', [x + 0.82, y - 0.05, 0.3], 0.135, 0.3, { segs: 36, rot: side });
    for (let k = 0; k < 9; k++) b.cyl('stairSteel', [x + 0.7 + k * 0.03, y - 0.05, 0.3], 0.15, 0.008, { segs: 36, rot: side });
    b.box('stairSteel', [x + 0.82, y - 0.05, 0.135], [0.24, 0.24, 0.07], { bevel: 0.005 });
    b.box('panelGreen', [x + 0.61, y + 0.02, 0.41], [0.055, 0.6, 0.56], { round: 0.024 });
    b.in([x + 0.638, y + 0.02, 0.41], Math.PI / 2, () => vent(b, 'panelGreen', [0.1, 0, 0.12], 0.2, 5));
    // Valve wheel on top.
    b.cyl('brass', [x + 0.2, y, z + r + 0.05], 0.014, 0.13, { segs: 14 });
    b.lathe('drumRed', [x + 0.2, y, z + r + 0.115], [[0.088, -0.008], [0.1, -0.004], [0.1, 0.004], [0.088, 0.008], [0.08, 0], [0.088, -0.008]], 36);
    for (let k = 0; k < 3; k++) b.box('drumRed', [x + 0.2, y, z + r + 0.115], [0.175, 0.012, 0.008], { bevel: 0.002, rot: [0, 0, k * 1.047] });
    const pipe: V3[] = bent([[x - 0.25, y, z + r - 0.02], [x - 0.25, y, 1.42], [x - 0.25, Y0 + 0.14, 1.42], [4.3, Y0 + 0.14, 1.42], [4.3, Y0 + 0.14, 0.72], [4.113, Y0 + 0.14, 0.72]], 0.13);
    tube(b, 'brass', pipe, 0.055, b.segs(22, 8));
    b.cyl('brass', [x - 0.25, y, z + r + 0.01], 0.085, 0.03, { segs: 32 });
    b.cyl('brass', [4.128, Y0 + 0.14, 0.72], 0.08, 0.026, { segs: 32, rot: side });
    for (const px of [4.4, 4.85]) { b.cyl('brass', [px, Y0 + 0.14, 1.42], 0.064, 0.03, { segs: 28, rot: side }); b.trim(() => b.box('brass', [px, Y0 + 0.07, 1.42], [0.022, 0.12, 0.022], { bevel: 0.003 })); }
    b.solid([x + 0.1, y, 0.45], [1.95, 0.72, 0.9]);
  });
  // Three gauges on a board.
  b.box('benchWood', [5.75, Y0 + 0.016, 1.72], [0.86, 0.032, 0.34], { bevel: 0.006 });
  for (let k = 0; k < 3; k++) b.in([6.02 - k * 0.27, Y0 + 0.032, 1.72], Math.PI, () => gauge(b, 0.105, [2.2, 3.6, 2.9][k]));
  cable(b, sag([6.1, Y0 + 0.02, 1.55], [x + 0.85, y - 0.05, 0.456], 0.05, 5), 0.006);
}

/** Round instrument with ticks and a needle; the front looks to -y. */
function gauge(b: Builder, r: number, needle: number) {
  const turn: V3 = [Math.PI / 2, 0, 0];
  b.lathe('brass', [0, 0, 0], [[r, 0], [r, 0.03], [r * 0.93, 0.037], [r * 0.87, 0.034], [r * 0.86, 0.012]], 44, turn);
  b.cyl('paper', [0, -0.011, 0], r * 0.87, 0.002, { segs: 40, rot: turn });
  b.trim(() => { for (let k = 0; k <= 12; k++) { const a = 0.75 + (k / 12) * 4.78; b.box('plastic', [-Math.sin(a) * r * 0.72, -0.0128, -Math.cos(a) * r * 0.72], [k % 3 ? 0.0018 : 0.0034, 0.0012, k % 3 ? 0.008 : 0.014], { bevel: 0, rot: [0, a, 0] }); } });
  b.box('drumRed', [-Math.sin(needle) * r * 0.3, -0.016, -Math.cos(needle) * r * 0.3], [0.0034, 0.0016, r * 0.78], { bevel: 0, rot: [0, needle, 0] });
  b.cyl('brass', [0, -0.017, 0], 0.008, 0.007, { segs: 16, rot: turn });
}

/** The wall of compartments: drawers below, sixty pigeonholes above. */
function pigeonholes(b: Builder) {
  const y0 = -10.75, y1 = -7.55, w = y1 - y0, cy = (y0 + y1) / 2, columns = 10, rows = 6, top = 0.86, h = 1.5, cw = (w - 0.03) / columns, ch = (h - 0.03) / rows;
  b.item('pigeonholes', () => b.in([X0 + 0.04, cy, 0], Math.PI / 2, () => {
    // In this frame the front looks to -y and the wall is at 0.
    b.box('stairSteel', [0, -0.2, 0.04], [w - 0.06, 0.34, 0.08], { bevel: 0.003 });
    b.box('benchWood', [0, -0.215, 0.44], [w, 0.41, 0.72], { bevel: 0.004 });
    b.box('benchWood', [0, -0.225, top - 0.02], [w + 0.03, 0.45, 0.04], { bevel: 0.006 });
    b.box('benchWood', [0, -0.012, top + h / 2], [w, 0.016, h], { bevel: 0 });
    for (let i = 0; i <= columns; i++) b.box('benchWood', [-w / 2 + 0.015 + i * cw, -0.16, top + h / 2], [i % columns ? 0.014 : 0.03, 0.28, h], { bevel: 0.002 });
    for (let j = 0; j <= rows; j++) b.box('benchWood', [0, -0.158, top + 0.012 + j * ch], [w - 0.04, 0.276, j % rows ? 0.012 : 0.024], { bevel: 0.002 });
    b.box('benchWood', [0, -0.17, top + h + 0.02], [w + 0.06, 0.34, 0.036], { bevel: 0.01 });
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) b.in([(i - 2) * (w / 5), -0.42, 0.2 + j * 0.235], 0, () => {
      b.box('benchWood', [0, -0.008, 0], [w / 5 - 0.02, 0.018, 0.218], { bevel: 0.005 });
      b.box('brass', [0, -0.018, 0.045], [0.1, 0.004, 0.05], { bevel: 0.001 });
      b.box('paper', [0, -0.0205, 0.045], [0.084, 0.0016, 0.034], { bevel: 0 });
      b.trim(() => tube(b, 'brass', [[-0.035, -0.017, -0.035], [-0.035, -0.034, -0.045], [-0.02, -0.036, -0.055], [0.02, -0.036, -0.055], [0.035, -0.034, -0.045], [0.035, -0.017, -0.035]], 0.0045, b.segs(8, 5)));
    });
    // What has been left in them: envelopes on edge, flat piles and rolls.
    for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
      const x = -w / 2 + 0.015 + (i + 0.5) * cw, z = top + 0.019 + j * ch, kind = b.random(), tone = b.pick(['paper', 'boxWhite', 'cardboard', 'noteYellow', 'paper'] as const);
      if (kind < 0.16) continue;
      if (kind < 0.5) { const n = 2 + Math.floor(b.random() * 4), turn = b.uniform(-0.03, 0.03); for (let k = 0; k < n; k++) b.box(k % 3 === 1 ? 'boxWhite' : tone, [x + b.uniform(-0.012, 0.012), -0.17 + b.uniform(-0.01, 0.012), z + 0.006 + k * 0.0125], [0.22, 0.2, 0.0112], { bevel: 0, rot: [0, 0, turn + b.uniform(-0.05, 0.05)] }); }
      else if (kind < 0.8) { const n = 3 + Math.floor(b.random() * 5); for (let k = 0; k < n; k++) b.box(b.random() < 0.3 ? 'boxWhite' : tone, [x - cw / 2 + 0.035 + k * 0.02, -0.16, z + 0.077], [0.008, 0.2, 0.15], { bevel: 0, rot: [0, 0.09 + b.uniform(0, 0.03), 0] }); }
      else for (let k = 0; k < 3; k++) b.cyl('paper', [x - 0.075 + k * 0.075, -0.165, z + 0.034], 0.033, 0.22, { segs: 20, rot: [Math.PI / 2, 0, 0] });
      b.trim(() => b.box('brass', [x, -0.3005, top + 0.012 + j * ch], [0.05, 0.002, 0.0095], { bevel: 0 }));
    }
    b.solid([0, -0.2, 1.2], [w + 0.04, 0.45, 2.4]);
  }));
}

/** A carrier: leather between two brass caps with rings of felt. It lies along x. */
export function carrier(b: Builder, at: V3, rot: V3, band: MaterialName) {
  const { r, l } = CARRIER;
  b.pose(at, rot, () => {
    const lie: V3 = [0, Math.PI / 2, 0];
    b.cyl('leather', [0, 0, 0], r - 0.004, l - 0.05, { segs: 20, rot: lie });
    b.cyl(band, [0, 0, 0], r - 0.0025, 0.035, { segs: 20, rot: lie });
    for (const s of [-1, 1]) {
      b.cyl('felt', [s * (l / 2 - 0.028), 0, 0], r, 0.016, { segs: 20, rot: lie });
      b.lathe('brass', [s * (l / 2 - 0.02), 0, 0], [[r - 0.003, 0], [r - 0.003, 0.01], [r - 0.012, 0.018], [0.012, 0.02], [0, 0.02]], 20, [0, (s * Math.PI) / 2, 0]);
    }
  });
}

/** The desk where the task cards are sorted, with the tray for what comes back. */
function sortingDesk(b: Builder) {
  const x = 4.3, y = -8.6, w = 2.3, d = 0.95, h = 0.9;
  b.item('table', () => {
    b.box('benchWood', [x, y, h - 0.022], [w, d, 0.044], { bevel: 0.008 });
    b.box('panelGreen', [x, y, h - 0.1], [w - 0.12, d - 0.12, 0.11], { bevel: 0.004 });
    for (const s of [-1, 1]) for (const e of [-1, 1]) { b.box('panelGreen', [x + s * (w / 2 - 0.1), y + e * (d / 2 - 0.1), 0.4], [0.07, 0.07, 0.8], { bevel: 0.006 }); b.cyl('brass', [x + s * (w / 2 - 0.1), y + e * (d / 2 - 0.1), 0.012], 0.05, 0.024, { segs: 24 }); }
    b.box('benchWood', [x, y, 0.2], [w - 0.2, d - 0.22, 0.03], { bevel: 0.004 });
    for (let k = 0; k < 3; k++) b.in([x + (k - 1) * 0.68, y - d / 2 + 0.06, h - 0.1], 0, () => { b.box('benchWood', [0, -0.006, 0], [0.6, 0.016, 0.092], { bevel: 0.004 }); pull(b, [0, -0.012, 0], 0.12, { m: 'brass', reach: 0.022 }); });
    b.box('felt', [x - 0.12, y - 0.1, h + 0.002], [1.35, 0.6, 0.004], { bevel: 0.001 });
    b.solid([x, y, h / 2], [w, d, h]);
  });
  // Tray under the bell of the return tube.
  const { x: tx, y: ty, z: tz, w: tw, d: td } = TRAY;
  b.box('felt', [tx, ty, tz - 0.0105], [tw - 0.02, td - 0.02, 0.025], { bevel: 0.002 });
  for (const s of [-1, 1]) { b.box('brass', [tx + s * (tw / 2 - 0.004), ty, tz + 0.03], [0.008, td, 0.106], { bevel: 0.002 }); b.box('brass', [tx, ty + s * (td / 2 - 0.004), tz + 0.02], [tw - 0.016, 0.008, 0.086], { bevel: 0.002 }); }
  // Three piles of cards, with a tab in a colour of their own each, and one that is being read.
  for (let k = 0; k < 3; k++) for (let i = 0; i < 9; i++) card(b, [x - 0.62 + k * 0.3 + b.uniform(-0.004, 0.004), y + 0.03 + b.uniform(-0.004, 0.004), h + 0.0052 + i * 0.0024], b.uniform(-0.05, 0.05), i === 8);
  card(b, [x + 0.24, y - 0.16, h + 0.0052], 0.22, true);
  card(b, [x - 0.28, y - 0.26, h + 0.0052], -0.12, true);
  for (let k = 0; k < 3; k++) carrier(b, [x - 0.98 + (k % 2) * 0.012, y - 0.26 + k * 0.095, h + CARRIER.r], [0, 0, 0.04 * (k - 1)], STATION_PAINT[k]);
  // Stamp and ink pad.
  b.box('stairSteel', [x + 0.36, y + 0.14, h + 0.013], [0.13, 0.09, 0.018], { bevel: 0.004 });
  b.box('notebook', [x + 0.36, y + 0.14, h + 0.0225], [0.11, 0.07, 0.003], { bevel: 0 });
  b.lathe('benchWood', [x + 0.49, y + 0.08, h + 0.0005], [[0, 0], [0.022, 0], [0.024, 0.012], [0.011, 0.022], [0.009, 0.045], [0.018, 0.062], [0.017, 0.078], [0, 0.086]], 28);
  bankersLamp(b, x - 0.86, y + 0.27, h);
}

/** Card with an abstract form on it: bars and boxes, no words. */
function card(b: Builder, at: V3, yaw: number, open: boolean) {
  b.in(at, yaw, () => {
    b.box('paper', [0, 0, 0], [0.19, 0.27, 0.0022], { bevel: 0 });
    if (open) b.trim(() => b.pose([0, 0, 0.0013], [-Math.PI / 2, 0, 0], () => print(b, [[-0.075, 0.1, 0.09, 0.009], ...[0.07, 0.055, 0.04, 0.025, -0.02, -0.035, -0.05].map((z, i): [number, number, number, number] => [-0.075, z, 0.15 - ((i * 37) % 5) * 0.012, 0.004]), [0.045, -0.115, 0.03, 0.03], [-0.075, -0.11, 0.07, 0.004]], 0)));
  });
}

function bankersLamp(b: Builder, x: number, y: number, z: number) {
  b.lathe('brass', [x, y, z], [[0, 0], [0.085, 0], [0.087, 0.006], [0.07, 0.016], [0.022, 0.024], [0.011, 0.04], [0.009, 0.2], [0.014, 0.21], [0.009, 0.22], [0.008, 0.33], [0, 0.332]], 40);
  // Shade: half a tube of green glass, white inside.
  const arc = (r: number): [number, number][] => Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 0.92 + 0.12; return [Math.cos(a) * r, Math.sin(a) * r]; });
  for (const [m, r, side] of [['lampGreen', 0.075, 1], ['lampWhite', 0.0725, -1]] as const) {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    arc(r).forEach(([u, v], i) => { for (const e of [-0.135, 0.135]) { pos.push(e, u, v); nor.push(0, (u / r) * side, (v / r) * side); uv.push(e, i * 0.02); } if (i) { const q = i * 2; if (side < 0) idx.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); else idx.push(q - 2, q + 1, q - 1, q - 2, q, q + 1); } });
    b.mesh(m, pos, uv, idx, [x, y - 0.02, z + 0.29], [0.18, 0, 0], nor);
  }
  for (const s of [-1, 1]) b.cyl('brass', [x + s * 0.137, y - 0.02, z + 0.326], 0.012, 0.012, { segs: 16, rot: [0, Math.PI / 2, 0] });
  b.cyl('bulbWarm', [x, y - 0.02, z + 0.315], 0.013, 0.2, { segs: 16, rot: [0, Math.PI / 2, 0] });
  if (b.baking) b.plane('bakeLamp', [x, y - 0.05, z + 0.27], [0.24, 0.12], true);
}

/** Spare carriers on a rack beside the stations. */
function carrierRack(b: Builder) {
  const x = 1.2, z0 = 1.3, w = 1.5;
  for (let j = 0; j < 3; j++) {
    const z = z0 + j * 0.26;
    b.box('benchWood', [x, Y1 - 0.09, z], [w, 0.17, 0.02], { bevel: 0.004 });
    b.box('brass', [x, Y1 - 0.17, z + 0.026], [w - 0.02, 0.006, 0.012], { bevel: 0.002 });
    for (let k = 0; k < 6; k++) if ((k * 5 + j * 3) % 7 !== 2) carrier(b, [x - w / 2 + 0.14 + k * 0.243, Y1 - 0.105, z + 0.0105 + CARRIER.r], [0, 0, 0], STATION_PAINT[(k + j) % 3]);
  }
  for (const s of [-1, 1]) b.box('benchWood', [x + s * (w / 2 + 0.01), Y1 - 0.09, z0 + 0.3], [0.022, 0.18, 0.72], { bevel: 0.004 });
  // Bench below for whoever waits.
  b.item('bench', () => {
    b.box('benchWood', [x + 0.2, Y1 - 0.26, 0.44], [1.1, 0.34, 0.04], { bevel: 0.008 });
    for (const s of [-1, 1]) { b.box('panelGreen', [x + 0.2 + s * 0.44, Y1 - 0.26, 0.21], [0.05, 0.3, 0.42], { bevel: 0.006 }); }
    b.box('panelGreen', [x + 0.2, Y1 - 0.26, 0.17], [0.84, 0.04, 0.06], { bevel: 0.005 });
    b.solid([x + 0.2, Y1 - 0.26, 0.23], [1.1, 0.34, 0.46]);
  });
}

/** Iron radiators below the windows, a fern, and the clock over the way in. */
function corner(b: Builder) {
  for (const cy of [-10.4, -8.2]) b.item('radiator', () => {
    for (let k = 0; k < 15; k++) { b.box('panelGreen', [6.94, cy - 0.49 + k * 0.07, 0.36], [0.15, 0.052, 0.5], { bevel: 0.016 }); }
    for (const z of [0.17, 0.55]) b.cyl('panelGreen', [6.94, cy, z], 0.026, 1.02, { segs: 16, rot: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) b.box('stairSteel', [6.94, cy + s * 0.42, 0.056], [0.1, 0.05, 0.112], { bevel: 0.004 });
    b.cyl('brass', [6.94, cy - 0.56, 0.2], 0.017, 0.11, { segs: 14, rot: [Math.PI / 2, 0, 0] });
    b.lathe('brass', [6.94, cy - 0.6, 0.2], [[0.018, 0], [0.02, 0.03], [0.014, 0.05], [0, 0.052]], 18);
    b.solid([6.96, cy, 0.32], [0.2, 1.12, 0.64]);
  });
  plant(b, 6.72, -6.3, 0, { h: 1.15, s: 1.15, n: 17 });
  b.in([2.05, Y0, 2.15], Math.PI, () => {
    const turn: V3 = [Math.PI / 2, 0, 0];
    b.lathe('benchWood', [0, 0, 0], [[0.19, 0], [0.19, 0.04], [0.17, 0.055], [0.152, 0.05], [0.15, 0.03]], 48, turn);
    b.cyl('paper', [0, -0.03, 0], 0.151, 0.002, { segs: 48, rot: turn });
    for (let k = 0; k < 12; k++) b.box('plastic', [0.128 * Math.sin((k * Math.PI) / 6), -0.0318, 0.128 * Math.cos((k * Math.PI) / 6)], [0.007, 0.0014, k % 3 ? 0.014 : 0.03], { bevel: 0, rot: [0, (k * Math.PI) / 6, 0] });
    for (const [a, l] of [[5.72, 0.075], [1.35, 0.11]]) b.box('plastic', [(l / 2 - 0.012) * Math.sin(a), -0.036, (l / 2 - 0.012) * Math.cos(a)], [0.009, 0.0016, l], { bevel: 0, rot: [0, a, 0] });
    b.cyl('brass', [0, -0.037, 0], 0.01, 0.006, { segs: 16, rot: turn });
  });
}

/** Enamel shade on a cord, with a warm bulb. */
function pendant(b: Builder, x: number, y: number, z: number, r = 0.17) {
  b.cyl('cable', [x, y, (z + 0.14 + H) / 2], 0.0035, H - z - 0.14, { segs: 8 });
  b.lathe('brass', [x, y, H - 0.022], [[0.042, 0.022], [0.04, 0.008], [0.012, 0]], 24);
  b.lathe('brass', [x, y, z + 0.09], [[0.034, 0], [0.034, 0.02], [0.02, 0.04], [0.013, 0.06], [0, 0.062]], 28);
  b.lathe('panelGreen', [x, y, z], [[r, 0], [r + 0.004, 0.003], [r, 0.008], [r * 0.82, 0.045], [r * 0.5, 0.078], [0.035, 0.1]], 48);
  b.lathe('lampWhite', [x, y, z], [[0.033, 0.096], [r * 0.5, 0.074], [r * 0.81, 0.042], [r - 0.002, 0.003]], 48);
  b.sphere('bulbWarm', [x, y, z + 0.032], 0.032, [1, 1, 1.15], 14);
  if (b.baking) b.plane('bakeLamp', [x, y, z - 0.004], [r * 1.75, r * 1.75], true);
}
function lamps(b: Builder) {
  for (const [x, y, z] of [[1.35, -8.45, 2.3], [3.85, -8.95, 2.06], [4.72, -8.95, 2.06], [2.2, -7.05, 2.14], [3.62, -7.05, 2.14], [5, -7.05, 2.14], [6.35, -9.3, 2.14], [0.9, -10.6, 2.2]] as const) pendant(b, x, y, z);
  // Three brass lamps on arms light the compartments.
  for (const y of [-10.2, -9.15, -8.1]) b.in([X0, y, 0], Math.PI / 2, () => {
    b.cyl('brass', [0, -0.012, 2.62], 0.045, 0.024, { segs: 28, rot: [Math.PI / 2, 0, 0] });
    tube(b, 'brass', bent([[0, -0.02, 2.62], [0, -0.72, 2.62], [0, -0.72, 2.56]], 0.06), 0.011, b.segs(12, 6));
    b.lathe('brass', [0, -0.72, 2.46], [[0.022, 0.105], [0.03, 0.095], [0.085, 0.03], [0.1, 0], [0.097, 0.002], [0.08, 0.03], [0.02, 0.09]], 36);
    b.sphere('bulbWarm', [0, -0.72, 2.495], 0.03, [1, 1, 1], 14);
    if (b.baking) b.plane('bakeLamp', [0, -0.72, 2.44], [0.34, 0.24], true);
  });
}
