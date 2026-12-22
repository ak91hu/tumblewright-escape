import type { Builder, V3 } from './builder.ts';
import { around, hinge, screws } from './fittings.ts';
import { tube } from './ruin.ts';

/**
 * The stairwell behind the fire door of the office, in the same coordinates as the office. It is the prologue
 * (flooded to 0.9 m above the landing) and, once the water has gone, the way down to the ground floor.
 * Dimensions follow tools/blender/scenes/flood.py.
 */
export const FIRE_DOOR = { x: 0.3, y: -12, w: 1, h: 2.1, wall: 0.2 };
const DX = FIRE_DOOR.x, YW = FIRE_DOOR.y;
export const WELL = { x0: DX - 2.2, x1: DX + 2.2, y0: YW - 0.2 - 6.2, y1: YW - 0.2, storey: 3.3, floors: 3 };
export const WATER_Z = 0.9;
/** Levels of the water: prologue, after the door has opened, and drained. */
export const WATER_LEVEL = { high: WATER_Z, low: -1.05, drained: -WELL.storey * WELL.floors + 0.035 };
export const STAIRS_VOLUME = { min: [WELL.x0, WELL.y0, -9.9] as V3, max: [WELL.x1, WELL.y1, 3] as V3, res: [10, 14, 36] as V3 };
export const LOBBY_LANDING: V3 = [DX, WELL.y1 - 0.15, -WELL.storey * WELL.floors];

const LY = WELL.y1 - 1.8, MY = WELL.y0 + 1.8, R = 0.165, STEPS = 10, TREAD = (LY - MY) / STEPS, HALF = R * STEPS;
const ANGLE = Math.atan2(HALF, LY - MY), RUN = Math.hypot(LY - MY, HALF);

/** Steel tube between two points. */
function rod(b: Builder, m: Parameters<Builder['cyl']>[0], p: V3, q: V3, r: number, segs = 14) {
  const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], len = Math.hypot(...d);
  b.cyl(m, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], r, len, { segs, rot: [0, Math.acos(d[2] / len), Math.atan2(d[1], d[0])] });
}

export function buildStairs(b: Builder) {
  const { x0, x1, y0, y1, storey, floors } = WELL, bottom = -storey * floors, top = 3, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = x1 - x0, d = y1 - y0, h = top - bottom, cz = (top + bottom) / 2;
  // Shell. The office side of the core is part of the office; both meet inside the 0.2 m wall.
  for (const s of [-1, 1]) b.box('stairPaint', [cx + s * (w / 2 + 0.05), cy, cz], [0.1, d, h], { bevel: 0, solid: true });
  b.box('stairPaint', [cx, y0 - 0.05, cz], [w + 0.2, 0.1, h], { bevel: 0, solid: true });
  const dl = DX - FIRE_DOOR.w / 2, dr = DX + FIRE_DOOR.w / 2;
  b.box('stairPaint', [(x0 + dl) / 2, y1 + 0.05, top / 2], [dl - x0, 0.1, top], { bevel: 0, solid: true });
  b.box('stairPaint', [(dr + x1) / 2, y1 + 0.05, top / 2], [x1 - dr, 0.1, top], { bevel: 0, solid: true });
  b.box('stairPaint', [DX, y1 + 0.05, (FIRE_DOOR.h + top) / 2], [FIRE_DOOR.w, 0.1, top - FIRE_DOOR.h], { bevel: 0 });
  // Below the office the wall has openings to the two rooms behind it.
  b.box('stairPaint', [(x0 + dl) / 2, y1 + 0.05, bottom / 2], [dl - x0, 0.1, -bottom], { bevel: 0, solid: true });
  b.box('stairPaint', [(dr + x1) / 2, y1 + 0.05, bottom / 2], [x1 - dr, 0.1, -bottom], { bevel: 0, solid: true });
  for (let f = 0; f < floors; f++) {
    const upper = -f * storey - 0.25, lower = -(f + 1) * storey + (f + 1 < floors ? FIRE_DOOR.h : 0);
    b.box('stairPaint', [DX, y1 + 0.05, (upper + lower) / 2], [FIRE_DOOR.w, 0.1, upper - lower], { bevel: 0, solid: true });
  }
  // Wider than the shaft, so that no light falls in along the edge.
  b.plane('stairPaint', [cx, cy, top - 0.002], [w + 0.19, d + 0.19], true);
  for (let f = 0; f <= floors; f++) {
    const z = -f * storey + 1.22;
    b.box('safetyYellow', [cx, y0 + 0.002, z], [w, 0.004, 0.1], { bevel: 0 });
    b.box('safetyYellow', [x1 - 0.002, cy, z], [0.004, d, 0.1], { bevel: 0 });
  }
  // Tall narrow window; its frosted pane carries the cold light of the dusk.
  const wy = y1 - 3.05, wz = 2.2;
  b.box('duskGlass', [x0 + 0.004, wy, wz], [0.008, 1.3, 1.5], { bevel: 0 });
  for (const s of [-1, 1]) { b.box('stairSteel', [x0 + 0.02, wy + s * 0.65, wz], [0.04, 0.06, 1.56], { bevel: 0.003 }); b.box('stairSteel', [x0 + 0.02, wy, wz + s * 0.75], [0.04, 1.36, 0.06], { bevel: 0.003 }); }
  b.box('stairSteel', [x0 + 0.02, wy, wz], [0.03, 0.035, 1.5], { bevel: 0.003 });

  for (let f = 0; f <= floors; f++) {
    const z = -f * storey;
    b.box('stairConcrete', [cx, (LY + y1) / 2, z - 0.125], [w, y1 - LY, 0.25], { solid: true });
    if (f < floors) b.box('safetyYellow', [cx, LY + 0.025, z + 0.0015], [w, 0.05, 0.003], { bevel: 0 });
    if (f === floors) b.box('stairConcrete', [cx, (y0 + LY) / 2, z - 0.125], [w, LY - y0, 0.25], { solid: true });
    // Right flight: from this landing up to the middle landing above it.
    if (f === 0 || f <= floors) flight(b, 1, z);
    // Left flight: from this landing down.
    if (f < floors) flight(b, -1, z);
    b.box('stairConcrete', [cx, (y0 + MY) / 2, z + HALF - 0.125], [w, MY - y0, 0.25], { solid: true });
    b.label(f === 0 ? 'floor3' : f === floors ? 'floor0' : `floor${3 - f}`, [DX + 1.05, y1 - 0.0165, z + 1.62], [0.34, 0.46], 0);
    b.box('signPlate', [DX + 1.05, y1 - 0.008, z + 1.62], [0.36, 0.016, 0.48], { bevel: 0.004 });
    lamps(b, z, f === 0);
    if (f === floors) lobbyDoor(b, z); else fireDoorFrame(b, z);
    if (f && f < floors) gateFrame(b, z);
  }
  for (let z = bottom + HALF; z < 0; z += storey / 2) b.solid([DX, (LY + MY) / 2, z], [0.12, LY - MY, storey]);
  b.solid([DX, (LY + MY) / 2, 1.2], [0.12, LY - MY, 2.6]);
  // Services.
  rod(b, 'pipeRed', [x0, y1 - 0.12, 2.82], [x1, y1 - 0.12, 2.82], 0.045, 20);
  rod(b, 'pipeRed', [x1 - 0.16, y0 + 0.16, bottom], [x1 - 0.16, y0 + 0.16, top], 0.07, 24);
  for (let z = bottom + 1; z < top; z += 1.6) b.cyl('stairSteel', [x1 - 0.16, y0 + 0.16, z], 0.08, 0.05, { segs: 24 });
  rod(b, 'plasticWhite', [x0 + 0.05, y1 - 0.03, 2.6], [x0 + 0.05, y0 + 0.05, 2.6], 0.012, 10);
  b.trim(() => {
    // Flanges of the riser with their bolts, clips of the conduit, a junction box, and the seal and stay of the window.
    for (let z = bottom + 1.8; z < top; z += 3.3) {
      const x = x1 - 0.16, y = y0 + 0.16;
      for (const e of [-1, 1]) b.cyl('pipeRed', [x, y, z + e * 0.011], 0.115, 0.019, { segs: 28 });
      for (let k = 0; k < 6; k++) b.cyl('stairSteel', [x + 0.094 * Math.cos(k * 1.047), y + 0.094 * Math.sin(k * 1.047), z], 0.008, 0.066, { segs: 6 });
    }
    for (let k = 0; k < 7; k++) b.box('plasticWhite', [x0 + 0.045, y1 - 0.5 - k * 0.85, 2.6], [0.044, 0.018, 0.034], { bevel: 0.003 });
    for (let k = 0; k < 4; k++) { const x = x0 + 0.5 + k * 1.15; b.cyl('stairSteel', [x, y1 - 0.12, 2.92], 0.005, 0.16, { segs: 8 }); b.cyl('stairSteel', [x, y1 - 0.12, 2.82], 0.049, 0.024, { segs: 24, rot: [0, Math.PI / 2, 0] }); }
    b.box('plasticWhite', [x0 + 0.03, y1 - 0.9, 2.6], [0.06, 0.13, 0.13], { bevel: 0.006 });
    for (const s of [-1, 1]) { b.box('rubber', [x0 + 0.014, wy + s * 0.614, wz], [0.02, 0.014, 1.44], { bevel: 0.003 }); b.box('rubber', [x0 + 0.014, wy, wz + s * 0.714], [0.02, 1.22, 0.014], { bevel: 0.003 }); }
    b.box('alu', [x0 + 0.05, wy + 0.62, wz - 0.2], [0.02, 0.022, 0.12], { bevel: 0.004 });
  });
  // The flood carried the cartons up here; they close the way to the next floor.
  b.item('washed-up cartons', () => {
    for (const [x, y, s, yaw, z] of [[-0.35, y0 + 0.5, 0.5, 0.2, HALF], [-1.1, y0 + 0.6, 0.55, -0.3, HALF], [-0.72, y0 + 1.25, 0.45, 0.6, HALF]] as const) b.box('wetCard', [x, y, z + s * 0.4], [s, s * 0.8, s * 0.8], { bevel: 0.012, rot: [0, 0, yaw] });
  });
  b.solid([(x0 + DX) / 2, y0 + 0.9, HALF + 0.6], [2.1, 1.8, 1.2]);
  b.anchor('lobbyDoor', [DX, y1 - 0.05, bottom + 1.1]);
  b.anchor('waterEdge', [(x0 + DX) / 2, LY - 1, -0.4]);
}

/** Ten steps between a floor landing at `z` and the middle landing above (side 1, right) or below (side -1, left). */
function flight(b: Builder, side: number, z: number) {
  const xa = side > 0 ? DX + 0.05 : WELL.x0, xb = side > 0 ? WELL.x1 : DX - 0.05, xm = (xa + xb) / 2, w = xb - xa, xr = DX + side * 0.1;
  for (let k = 1; k <= STEPS; k++) {
    const t = z + side * R * k, y = LY - TREAD * (k - 0.5);
    if (k < STEPS || side < 0) b.box('stairConcrete', [xm, y, t - (R + 0.12) / 2], [w - 0.002 * (k % 2), TREAD + 0.02, R + 0.12]);
    b.box('safetyYellow', [xm, y + side * (TREAD / 2 - 0.02), t + 0.002], [w - 0.02, 0.04, 0.005], { bevel: 0 });
    // Two grooves in the nosing, and a foot plate under every second post.
    b.trim(() => {
      for (const e of [-0.008, 0.008]) b.box('hole', [xm, y + side * (TREAD / 2 - 0.02) + e, t + 0.0047], [w - 0.02, 0.0025, 0.0006], { bevel: 0 });
      if (k % 2) b.box('stairSteel', [xr, y, t + 0.004], [0.05, 0.06, 0.008], { bevel: 0.0015 });
    });
    const rail = z + 0.9 + side * HALF * ((LY - y) / (LY - MY));
    b.box('stairSteel', [xr, y, (t + rail) / 2], [0.012, 0.03, rail - t], { bevel: 0.002 });
  }
  b.box('stairConcrete', [xm, (LY + MY) / 2, z + side * HALF / 2 - 0.09 - 0.2 / Math.cos(ANGLE) + (side > 0 ? 0 : -0.08)], [w, RUN, 0.16], { bevel: 0, rot: [-side * ANGLE, 0, 0] });
  rod(b, 'stairSteel', [xr, LY, z + 0.9], [xr, MY, z + 0.9 + side * HALF], 0.022);
  // Brackets of the rail along the wall.
  if (side > 0) b.trim(() => { for (const k of [0.08, 0.36, 0.64, 0.92]) {
    const y = LY + (MY - LY) * k, h = z + 0.9 + HALF * k;
    tube(b, 'stairSteel', [[WELL.x1 - 0.004, y, h - 0.07], [WELL.x1 - 0.045, y, h - 0.07], [WELL.x1 - 0.068, y, h - 0.05], [WELL.x1 - 0.07, y, h - 0.018]], 0.007, 8);
    b.cyl('stairSteel', [WELL.x1 - 0.004, y, h - 0.07], 0.034, 0.008, { segs: 20, rot: [0, Math.PI / 2, 0] });
  } });
  if (side > 0) rod(b, 'stairSteel', [WELL.x1 - 0.07, LY, z + 0.9], [WELL.x1 - 0.07, MY, z + 0.9 + HALF], 0.02);
  else rod(b, 'stairSteel', [DX, LY + 0.05, z], [DX, LY + 0.05, z + 0.95], 0.03);
  // The collider is a smooth ramp along the step edges.
  b.ramp([xm, (LY + MY) / 2, z + side * HALF / 2 - 0.05 + (side > 0 ? 0.06 : 0.06)], [w, RUN, 0.1], -side * ANGLE);
}

function lamps(b: Builder, z: number, upper: boolean) {
  const y = WELL.y1;
  b.box('plasticWhite', [DX, y - 0.04, z + 2.4], [0.38, 0.07, 0.17], { bevel: 0.006 });
  b.label('exit', [DX, y - 0.0765, z + 2.4], [0.34, 0.13]);
  if (upper) {
    b.box('plasticWhite', [DX - 1.05, y - 0.045, 2.45], [0.32, 0.09, 0.12], { bevel: 0.01 });
    b.box('bulkheadLit', [DX - 1.05, y - 0.092, 2.45], [0.27, 0.004, 0.08], { bevel: 0 });
    b.box('plasticWhite', [WELL.x0 + 0.045, y - 5.1, 2.35], [0.09, 0.32, 0.12], { bevel: 0.01 });
    b.box('lensDead', [WELL.x0 + 0.092, y - 5.1, 2.35], [0.004, 0.27, 0.08], { bevel: 0 });
  } else {
    b.box('plasticWhite', [DX - 1.05, y - 0.045, z + 2.25], [0.32, 0.09, 0.12], { bevel: 0.01 });
    b.box('bulkheadLit', [DX - 1.05, y - 0.092, z + 2.25], [0.27, 0.004, 0.08], { bevel: 0 });
    // The landings of the rooms have a second lamp under the slab.
    if (z > -WELL.storey * WELL.floors) {
      b.box('plasticWhite', [DX + 0.75, y - 1, z + 3.015], [0.62, 0.16, 0.07], { bevel: 0.01 });
      b.box('bulkheadLit', [DX + 0.75, y - 1, z + 2.979], [0.56, 0.11, 0.004], { bevel: 0 });
    }
  }
  if (!b.baking) return;
  // Larger emitters of the same total power keep the baked light free of noise.
  b.plane('bakeWarm', [DX - 1.05, y - 0.5, z + (upper ? 2.6 : 2.35)], [0.9, 0.7], true);
  if (!upper && z > -WELL.storey * WELL.floors) b.plane('bakeWarm', [DX + 0.75, y - 1, z + 2.97], [0.9, 0.7], true);
  b.wall('bakeGreen', [DX, y - 0.09, z + 2.4], [0.5, 0.25]);
  if (upper) b.wall('bakeDusk', [WELL.x0 + 0.03, y - 3.05, 2.2], [1.3, 1.5], Math.PI / 2);
}

/** Guides and box of the roller grille that closes the flight down; the grille itself moves and belongs to the game. */
function gateFrame(b: Builder, z: number) {
  const y = LY + 0.16;
  b.box('stairSteel', [(WELL.x0 + DX) / 2 - 0.025, y, z + 2.68], [DX - WELL.x0 - 0.05, 0.27, 0.27], { bevel: 0.02 });
  for (const x of [WELL.x0 + 0.022, DX - 0.072]) b.box('stairSteel', [x, y, z + 1.275], [0.044, 0.07, 2.55], { bevel: 0.004 });
  b.trim(() => {
    for (const x of [WELL.x0 + 0.1, WELL.x0 + 0.8, DX - 0.8, DX - 0.15]) for (const e of [-0.1, 0.1]) b.cyl('steel', [x, y + e, z + 2.543], 0.008, 0.006, { segs: 6 });
    for (const h of [0.3, 1.2, 2.1]) b.cyl('steel', [DX - 0.072, y + 0.037, z + h], 0.007, 0.005, { segs: 6, rot: [Math.PI / 2, 0, 0] });
  });
}

/** The closed door at the bottom leads to the lobby. */
function lobbyDoor(b: Builder, z: number) {
  const y = WELL.y1;
  b.box('fireDoor', [DX, y - 0.02, z + 1.05], [0.98, 0.04, 2.09], { bevel: 0.003 });
  for (const s of [-1, 1]) b.box('fireDoor', [DX + s * 0.53, y - 0.03, z + 1.08], [0.06, 0.06, 2.16]);
  b.box('fireDoor', [DX, y - 0.03, z + 2.13], [1.12, 0.06, 0.06]);
  b.box('alu', [DX + 0.02, y - 0.09, z + 1], [0.74, 0.03, 0.034]);
  for (const s of [-1, 1]) b.box('stairSteel', [DX + 0.02 + s * 0.4, y - 0.07, z + 1], [0.07, 0.06, 0.09]);
}

function fireDoorFrame(b: Builder, z: number) {
  const y = YW - 0.1;
  for (const s of [-1, 1]) b.box('fireDoor', [DX + s * (FIRE_DOOR.w / 2 + 0.024), y, z + 1.08], [0.06, 0.24, 2.16]);
  b.box('fireDoor', [DX, y, z + FIRE_DOOR.h + 0.024], [1.12, 0.24, 0.06]);
  b.box('stairConcrete', [DX, y, z - 0.125], [FIRE_DOOR.w, 0.2, 0.25], { bevel: 0.003, solid: true });
  // In the bake the doors are shut.
  if (b.baking && z) b.box('fireDoor', [DX, y, z + FIRE_DOOR.h / 2], [FIRE_DOOR.w, 0.05, FIRE_DOOR.h], { bevel: 0 });
}

/** Door leaf with its origin on the hinge axis; the push bar is on the stairwell side (-y). The doors of the lower rooms have no pane. */
export function buildFireDoor(b: Builder, pane = true) {
  const W = FIRE_DOOR.w - 0.02, vx0 = W / 2 + 0.12, vx1 = W / 2 + 0.3, vz0 = 1.2, vz1 = 1.85, top = FIRE_DOOR.h - 0.01;
  const leaf = (x: number, z: number, sx: number, sz: number) => b.box('fireDoor', [x, 0, z], [sx, 0.05, sz], { bevel: 0.003 });
  if (pane) {
    leaf(W / 2, (0.01 + vz0) / 2, W, vz0 - 0.01);
    leaf(W / 2, (vz1 + top) / 2, W, top - vz1);
    leaf(vx0 / 2, (vz0 + vz1) / 2, vx0, vz1 - vz0);
    leaf((vx1 + W) / 2, (vz0 + vz1) / 2, W - vx1, vz1 - vz0);
    b.wall('wireGlass', [(vx0 + vx1) / 2, 0, (vz0 + vz1) / 2], [vx1 - vx0, vz1 - vz0]);
  } else leaf(W / 2, (0.01 + top) / 2, W, top - 0.01);
  for (const x of [0.1, W - 0.06]) b.box('stairSteel', [x, -0.058, 1], [0.07, 0.066, 0.09], { bevel: 0.006 });
  b.box('brushed', [W / 2, -0.0265, 0.16], [W - 0.06, 0.003, 0.28], { bevel: 0.001 });
  b.box('alu', [W - 0.1, 0.05, 1.05], [0.12, 0.02, 0.02]);
  b.box('brushed', [W - 0.06, 0.029, 1.05], [0.05, 0.008, 0.16], { bevel: 0.002 });
  b.box('stairSteel', [0.2, 0.05, 2.03], [0.24, 0.05, 0.06], { bevel: 0.004 });
  b.trim(() => {
    // Kick plate and pane are held by screws; a frame of steel holds the wired glass, on both sides.
    b.in([W / 2, -0.028, 0.16], 0, () => screws(b, around(W - 0.06, 0.28, 0.016, 3)));
    if (pane) for (const y of [-0.03, 0.03]) {
      for (const x of [vx0, vx1]) b.box('stairSteel', [x, y, (vz0 + vz1) / 2], [0.026, 0.014, vz1 - vz0 + 0.026], { bevel: 0.003 });
      for (const z of [vz0, vz1]) b.box('stairSteel', [(vx0 + vx1) / 2, y, z], [vx1 - vx0, 0.014, 0.026], { bevel: 0.003 });
    }
    for (const z of [0.25, 1.05, 1.85]) hinge(b, [0.004, 0.03, z], 'stairSteel', 0.1);
  });
}
/** The moving bar of the panic hardware, same origin as the leaf. */
export const buildPushBar = (b: Builder) => b.box('brushed', [(FIRE_DOOR.w - 0.02) / 2 + 0.02, -0.09, 1], [FIRE_DOOR.w - 0.26, 0.03, 0.034], { bevel: 0.006 });

/** Roller grille with its origin at the lower edge of its box: tubes on chains and a heavy rail at the foot. */
export function buildGate(b: Builder, w: number, h: number) {
  const n = 23, step = (h - 0.05) / n;
  for (let k = 0; k < n; k++) b.cyl('stairSteel', [0, 0, -(k + 0.5) * step], 0.0085, w - 0.02, { segs: 12, rot: [0, Math.PI / 2, 0] });
  for (let i = 0; i < 9; i++) for (let k = 0; k < n; k++) b.box('steel', [-w / 2 + 0.1 + (i * (w - 0.2)) / 8 + (k % 2 ? 0.012 : 0), 0, -(k + 1) * step + 0.004], [0.007, 0.022, step * 0.98], { bevel: 0 });
  b.box('stairSteel', [0, 0, 0.032 - h], [w - 0.004, 0.045, 0.056], { bevel: 0.006 });
  b.box('safetyYellow', [0, -0.0232, 0.032 - h], [w - 0.03, 0.001, 0.02], { bevel: 0 });
}

/** Level of the water in the stairwell, seconds after the door has burst open. */
export const floodLevel = (t: number) => { const k = Math.min(1, Math.max(0, (t - 0.5) / 10.5)); return WATER_LEVEL.high + (WATER_LEVEL.low - WATER_LEVEL.high) * k * k * (3 - 2 * k); };

export type Float = 'tile' | 'paper' | 'carton' | 'bottle' | 'cup' | 'binder' | 'plank' | 'foam' | 'crate' | 'bin' | 'cork';
/** Things that float on the flood: [kind, x, y, yaw]. */
export const DEBRIS: [Float, number, number, number][] = [
  ['tile', WELL.x0 + 0.8, WELL.y1 - 2, 0.6], ['tile', DX + 1.4, WELL.y1 - 1.2, 1.9], ['tile', WELL.x0 + 1.9, WELL.y0 + 1.6, 0.3],
  ['paper', DX - 0.5, WELL.y1 - 1.5, 0.4], ['paper', DX + 0.9, WELL.y1 - 2.6, 2.2], ['paper', WELL.x0 + 0.4, WELL.y1 - 3, 1.1],
  ['carton', WELL.x1 - 0.7, WELL.y0 + 2.3, 0.5], ['bottle', DX - 1.3, WELL.y1 - 2.4, 0.9], ['bottle', DX + 1.1, WELL.y1 - 3.3, 2.4],
  ['plank', DX - 1.5, WELL.y1 - 1.1, 0.25], ['crate', DX - 1.6, WELL.y1 - 4.4, 0.7], ['bin', DX + 0.75, WELL.y1 - 0.75, 1.3], ['foam', DX - 0.75, WELL.y1 - 2.2, 0.8], ['foam', DX + 1.7, WELL.y1 - 2.1, 2.6],
  ['binder', DX - 0.2, WELL.y1 - 2.1, 2.0], ['binder', DX - 1.8, WELL.y1 - 3.2, 0.5], ['cup', DX + 0.35, WELL.y1 - 1.35, 0.2], ['cup', DX - 0.95, WELL.y1 - 1.75, 1.7], ['cup', DX - 1.2, WELL.y1 - 3.6, 2.9],
  ['cork', DX + 0.5, WELL.y1 - 2.0, 0], ['cork', DX - 0.45, WELL.y1 - 2.9, 0], ['cork', DX - 1.95, WELL.y1 - 1.6, 0], ['paper', DX - 1.0, WELL.y1 - 2.75, 2.7], ['paper', DX + 1.5, WELL.y1 - 1.7, 0.2],
  ['carton', DX - 1.75, WELL.y1 - 2.5, 1.2], ['bottle', DX + 0.1, WELL.y1 - 0.65, 0.5],
];
/** What the flood carries into the office, in this order: size of its footprint and the depth of water that lifts it. */
export const CARGO: { kind: Float; radius: number; draft: number }[] = [
  { kind: 'cup', radius: 0.05, draft: 0.015 }, { kind: 'paper', radius: 0.14, draft: 0.006 }, { kind: 'foam', radius: 0.14, draft: 0.02 }, { kind: 'bottle', radius: 0.1, draft: 0.02 }, { kind: 'carton', radius: 0.22, draft: 0.05 }, { kind: 'binder', radius: 0.17, draft: 0.04 },
  { kind: 'cork', radius: 0.04, draft: 0.01 }, { kind: 'tile', radius: 0.3, draft: 0.02 }, { kind: 'crate', radius: 0.26, draft: 0.06 }, { kind: 'paper', radius: 0.14, draft: 0.006 }, { kind: 'bottle', radius: 0.1, draft: 0.02 }, { kind: 'foam', radius: 0.14, draft: 0.02 }, { kind: 'bin', radius: 0.17, draft: 0.05 }, { kind: 'cup', radius: 0.05, draft: 0.015 },
];
export function buildDebris(b: Builder, kind: Float) {
  if (kind === 'tile') b.box('ceilingTile', [0, 0, 0.003], [0.6, 0.6, 0.016], { bevel: 0.002 });
  else if (kind === 'paper') b.box('wetPaper', [0, 0, 0.002], [0.21, 0.297, 0.001], { bevel: 0 });
  else if (kind === 'carton') b.box('wetCard', [0, 0, 0.05], [0.42, 0.32, 0.3], { bevel: 0.012, rot: [0.25, 0.12, 0] });
  else if (kind === 'cup') b.lathe('wetPaper', [0, 0, 0.012], [[0, -0.045], [0.027, -0.045], [0.037, 0.045], [0.039, 0.047], [0.035, 0.045], [0.025, -0.041], [0, -0.041]], 24, [1.25, 0.2, 0]);
  else if (kind === 'binder') { b.box('drumRed', [0, 0, 0.02], [0.28, 0.32, 0.004], { bevel: 0.001, rot: [0, 0.05, 0] }); b.box('wetPaper', [0.012, 0, -0.012], [0.21, 0.297, 0.05], { bevel: 0.002 }); b.box('drumRed', [0, 0, -0.04], [0.28, 0.32, 0.004], { bevel: 0.001 }); b.box('drumRed', [-0.14, 0, -0.01], [0.004, 0.32, 0.062], { bevel: 0.001 }); }
  else if (kind === 'plank') b.box('oak', [0, 0, 0.002], [0.2, 1.15, 0.022], { bevel: 0.002 });
  else if (kind === 'foam') { b.box('ceilingTile', [0, 0, 0.03], [0.24, 0.16, 0.07], { bevel: 0.012 }); b.box('ceilingTile', [0.07, 0, 0.08], [0.08, 0.16, 0.05], { bevel: 0.012 }); }
  else if (kind === 'crate') {
    for (const s of [-1, 1]) { b.box('capBlue', [s * 0.19, 0, 0.07], [0.012, 0.3, 0.22], { bevel: 0.004 }); b.box('capBlue', [0, s * 0.144, 0.07], [0.38, 0.012, 0.22], { bevel: 0.004 }); b.box('capBlue', [s * 0.2, 0, 0.17], [0.03, 0.32, 0.02], { bevel: 0.004 }); b.box('capBlue', [0, s * 0.155, 0.17], [0.41, 0.03, 0.02], { bevel: 0.004 }); }
    b.box('capBlue', [0, 0, -0.035], [0.38, 0.3, 0.012], { bevel: 0.004 });
  } else if (kind === 'bin') b.lathe('anthracite', [0, 0, 0.03], [[0, -0.15], [0.105, -0.15], [0.135, 0.15], [0.14, 0.155], [0.13, 0.15], [0.1, -0.142], [0, -0.142]], 32, [1.35, 0.1, 0]);
  else if (kind === 'cork') b.cyl('wetCard', [0, 0, 0.004], 0.013, 0.04, { rot: [1.5, 0, 0], segs: 12 });
  else {
    // A drinks bottle with a foot, two grooves for the grip and a neck.
    b.lathe('bottlePlastic', [0, 0, 0.012], [[0, -0.104], [0.022, -0.11], [0.029, -0.108], [0.033, -0.1], [0.033, -0.052], [0.0305, -0.046], [0.033, -0.04], [0.033, -0.016], [0.0305, -0.01], [0.033, -0.004], [0.033, 0.036], [0.031, 0.054], [0.025, 0.074], [0.016, 0.092], [0.0125, 0.1], [0.0125, 0.118]], 28, [-Math.PI / 2, 0, 0]);
    b.cyl('capBlue', [0, 0.118, 0.012], 0.015, 0.018, { rot: [Math.PI / 2, 0, 0], segs: 16 });
  }
}
