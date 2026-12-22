import type { Builder, V3 } from './builder.ts';
import { buildDebris, type Float } from './debris.ts';
import { around, hinge, screws } from './fittings.ts';
import { chair } from './props.ts';
import { tube } from './ruin.ts';

/**
 * The stairwell behind the fire door of the office, in the same coordinates as the office. It is the prologue
 * (flooded to 0.9 m above the landing) and, once the water has gone, the way down to the ground floor.
 * Dimensions follow tools/blender/scenes/flood.py.
 */
export const FIRE_DOOR = { x: 0.3, y: -12, w: 1, h: 2.1, wall: 0.2 };
const DX = FIRE_DOOR.x, YW = FIRE_DOOR.y;
export const WELL = { x0: DX - 2.2, x1: DX + 2.2, y0: YW - 0.2 - 6.2, y1: YW - 0.2, storey: 3.3, floors: 3, /** Storeys over the office, and the roof over all of them. */ above: 2, roof: 9.9 };
export const WATER_Z = 0.9;
/** Levels of the water: prologue, after the door has opened, and drained. */
export const WATER_LEVEL = { high: WATER_Z, low: -1.05, drained: -WELL.storey * WELL.floors + 0.035 };
export const STAIRS_VOLUME = { min: [WELL.x0, WELL.y0, -9.9] as V3, max: [WELL.x1, WELL.y1, WELL.roof] as V3, res: [10, 14, 55] as V3 };
export const LOBBY_LANDING: V3 = [DX, WELL.y1 - 0.15, -WELL.storey * WELL.floors];

const LY = WELL.y1 - 1.8, MY = WELL.y0 + 1.8, R = 0.165, STEPS = 10, TREAD = (LY - MY) / STEPS, HALF = R * STEPS;
/** Half of the open eye between the flights over the office: one looks up through it to the roof. */
const EYE = 0.6;
const ANGLE = Math.atan2(HALF, LY - MY), RUN = Math.hypot(LY - MY, HALF);

/** Steel tube between two points. */
function rod(b: Builder, m: Parameters<Builder['cyl']>[0], p: V3, q: V3, r: number, segs = 14) {
  const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], len = Math.hypot(...d);
  b.cyl(m, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], r, len, { segs, rot: [0, Math.acos(d[2] / len), Math.atan2(d[1], d[0])] });
}

export function buildStairs(b: Builder) {
  const { x0, x1, y0, y1, storey, floors, above, roof: top } = WELL, bottom = -storey * floors, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = x1 - x0, d = y1 - y0, h = top - bottom, cz = (top + bottom) / 2;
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
  for (let f = -above; f <= floors; f++) {
    const z = -f * storey + 1.22;
    b.box('safetyYellow', [cx, y0 + 0.002, z], [w, 0.004, 0.1], { bevel: 0 });
    b.box('safetyYellow', [x1 - 0.002, cy, z], [0.004, d, 0.1], { bevel: 0 });
  }

  for (let f = -above; f <= floors; f++) {
    const z = -f * storey, over = f < 0;
    b.box('stairConcrete', [cx, (LY + y1) / 2, z - 0.125], [w, y1 - LY, 0.25], { solid: true });
    if (f < floors) b.box('safetyYellow', [cx, LY + 0.025, z + 0.0015], [w, 0.05, 0.003], { bevel: 0 });
    if (f === floors) b.box('stairConcrete', [cx, (y0 + LY) / 2, z - 0.125], [w, LY - y0, 0.25], { solid: true });
    // Right flight: from this landing up to the middle landing above it. Left flight: from this landing down.
    flight(b, 1, z, over);
    if (f < floors) flight(b, -1, z, over);
    b.box('stairConcrete', [cx, (y0 + MY) / 2, z + HALF - 0.125], [w, MY - y0, 0.25], { solid: true });
    if (over) {
      guard(b, [DX - EYE, DX + EYE], LY + 0.05, z);
      guard(b, [f === -above ? x0 + 0.03 : DX - EYE, DX + EYE], MY - 0.05, z + HALF);
    }
    b.label(over ? `floor${3 - f}` : f === floors ? 'floor0' : `floor${3 - f}`, [DX + 1.05, y1 - 0.0165, z + 1.62], [0.34, 0.46], 0);
    b.box('signPlate', [DX + 1.05, y1 - 0.008, z + 1.62], [0.36, 0.016, 0.48], { bevel: 0.004 });
    lamps(b, z);
    if (f === floors || over) lobbyDoor(b, z); else fireDoorFrame(b, z);
    if (f > 0 && f < floors) gateFrame(b, z);
  }
  for (let z = bottom + HALF; z < 0; z += storey / 2) b.solid([DX, (LY + MY) / 2, z], [0.12, LY - MY, storey]);
  b.solid([DX, (LY + MY) / 2, 1.2], [0.12, LY - MY, 2.6]);
  for (let k = 0; k <= above; k++) landingWindow(b, k * storey + HALF, k === above ? 1.1 : 1.5);
  skylight(b);
  shut(b);
  services(b);
  b.anchor('lobbyDoor', [DX, y1 - 0.05, bottom + 1.1]);
  b.anchor('waterEdge', [(x0 + DX) / 2, LY - 1, -0.4]);
}

/** Railing along the edge of a landing over the eye. */
function guard(b: Builder, [xa, xb]: [number, number], y: number, z: number) {
  const n = Math.round((xb - xa) / 0.115);
  rod(b, 'stairSteel', [xa, y, z + 1], [xb, y, z + 1], 0.022);
  rod(b, 'stairSteel', [xa, y, z + 0.09], [xb, y, z + 0.09], 0.011, 8);
  for (const x of [xa, xb]) rod(b, 'stairSteel', [x, y, z], [x, y, z + 1.03], 0.024);
  for (let k = 1; k < n; k++) rod(b, 'stairSteel', [xa + ((xb - xa) * k) / n, y, z + 0.09], [xa + ((xb - xa) * k) / n, y, z + 0.99], 0.0065, 6);
}

/** Window over a middle landing: a deep sill, a steel frame and frosted panes that carry the cold light of the dusk. */
function landingWindow(b: Builder, landing: number, height: number) {
  const { y0 } = WELL, x = DX, y = y0, z = landing + 0.95 + height / 2, w = 1.7;
  b.box('duskGlass', [x, y + 0.004, z], [w, 0.008, height], { bevel: 0 });
  for (const s of [-1, 1]) { b.box('stairSteel', [x + s * w / 2, y + 0.022, z], [0.06, 0.044, height + 0.06], { bevel: 0.003 }); b.box('stairSteel', [x, y + 0.022, z + s * height / 2], [w + 0.06, 0.044, 0.06], { bevel: 0.003 }); }
  for (const k of [-1, 1]) b.box('stairSteel', [x + k * w / 6, y + 0.018, z], [0.03, 0.036, height], { bevel: 0.003 });
  b.box('stairSteel', [x, y + 0.018, z + height * 0.22], [w, 0.036, 0.03], { bevel: 0.003 });
  b.box('stairConcrete', [x, y + 0.06, z - height / 2 - 0.055], [w + 0.2, 0.12, 0.05], { bevel: 0.006 });
  b.trim(() => {
    for (const k of [-1, 0, 1]) for (const s of [-1, 1]) b.box('rubber', [x + k * w / 3 + s * (w / 6 - 0.022), y + 0.014, z], [0.012, 0.018, height - 0.06], { bevel: 0.003 });
    b.box('alu', [x + 0.05, y + 0.05, z - height * 0.2], [0.02, 0.022, 0.13], { bevel: 0.004 });
  });
  if (b.baking) b.wall('bakeDusk', [x, y + 0.03, z], [w, height], Math.PI);
}

/** The roof over the eye is a lantern of steel and wired glass. */
function skylight(b: Builder) {
  const z = WELL.roof, y = (LY + MY) / 2, w = 1.5, d = LY - MY;
  b.box('duskGlass', [DX, y, z - 0.012], [w, d, 0.008], { bevel: 0 });
  for (const s of [-1, 1]) { b.box('stairSteel', [DX + s * w / 2, y, z - 0.09], [0.05, d + 0.05, 0.18], { bevel: 0.004 }); b.box('stairSteel', [DX, y + s * d / 2, z - 0.09], [w, 0.05, 0.18], { bevel: 0.004 }); }
  for (let k = 1; k < 5; k++) b.box('stairSteel', [DX, y - d / 2 + (d * k) / 5, z - 0.05], [w, 0.035, 0.07], { bevel: 0.003 });
  b.box('stairSteel', [DX, y, z - 0.05], [0.035, d, 0.07], { bevel: 0.003 });
  if (b.baking) b.plane('bakeDusk', [DX, y, z - 0.2], [w, d], true);
}

/** The way up is closed: a barred gate with a chain, and behind the landing's rail what the flood has washed together. */
function shut(b: Builder) {
  const { x0, y0 } = WELL, xb = DX + 0.03, y = MY - 0.05, z = HALF, h = 2.35, n = 17;
  b.item('gate to the upper floors', () => {
    for (const x of [x0 + 0.03, x0 + 1.12, xb]) b.box('stairSteel', [x, y, z + h / 2], [0.05, 0.05, h], { bevel: 0.004 });
    for (const k of [0.1, 1.16, h - 0.06]) b.box('stairSteel', [(x0 + xb) / 2, y, z + k], [xb - x0 - 0.05, 0.036, 0.05], { bevel: 0.004 });
    for (let k = 1; k < n; k++) { const x = x0 + 0.03 + ((xb - x0 - 0.03) * k) / n; rod(b, 'stairSteel', [x, y, z + 0.1], [x, y, z + h + 0.05], 0.009, 8); b.cyl('stairSteel', [x, y, z + h + 0.075], 0.0105, 0.05, { r2: 0.001, segs: 6 }); }
    b.trim(() => {
      // Three turns of chain around the lock post, and the padlock.
      for (let k = 0; k < 14; k++) { const a = k * 0.9, r = 0.055; b.pose([x0 + 1.12 + r * Math.cos(a), y + r * Math.sin(a), z + 1.02 + 0.006 * k], [k % 2 ? 1.2 : 0, 0.3, a + Math.PI / 2], () => tube(b, 'steel', Array.from({ length: 9 }, (_, i): V3 => [0.017 * Math.cos((i / 8) * 6.283), 0.01 * Math.sin((i / 8) * 6.283), 0]), 0.0032, 5)); }
      b.box('brass', [x0 + 1.12, y + 0.075, z + 0.95], [0.05, 0.022, 0.042], { round: 0.005 });
      tube(b, 'steel', [[x0 + 1.105, y + 0.075, z + 0.965], [x0 + 1.105, y + 0.075, z + 1], [x0 + 1.12, y + 0.075, z + 1.014], [x0 + 1.135, y + 0.075, z + 1], [x0 + 1.135, y + 0.075, z + 0.965]], 0.0035, 6);
    });
    b.box('plasticWhite', [x0 + 0.58, y - 0.03, z + 1.5], [0.44, 0.006, 0.3], { bevel: 0.001 });
    b.box('plasticWhite', [x0 + 0.58, y + 0.03, z + 1.5], [0.44, 0.006, 0.3], { bevel: 0.001 });
  });
  b.label('gateSign', [x0 + 0.58, y - 0.0335, z + 1.5], [0.43, 0.29], 0);
  b.solid([(x0 + DX) / 2, y, z + 1.25], [DX - x0 + 0.1, 0.08, 2.5]);
  b.item('washed-up things', () => {
    b.pose([-1.35, y0 + 0.42, z], [0, 0, 0.12], () => buildDebris(b, 'carton'));
    b.pose([-1.3, y0 + 0.46, z + 0.31], [0.05, -0.04, 0.7], () => buildDebris(b, 'parcel'));
    b.pose([-0.82, y0 + 0.36, z], [0, 0, 1.35], () => buildDebris(b, 'crate'));
    b.pose([-0.35, y0 + 0.6, z], [0, 0, 0.5], () => buildDebris(b, 'parcel'));
    b.pose([-0.95, y0 + 0.92, z + 0.01], [0, 0, 1.2], () => buildDebris(b, 'tile'));
    b.pose([-0.42, y0 + 1.05, z], [0, 0, 2.4], () => buildDebris(b, 'bin'));
    b.pose([-0.68, y0 + 1.3, z], [0, 0, 0.4], () => buildDebris(b, 'sheaf'));
  });
  b.pose([-1.42, y0 + 1.25, z + 0.3], [1.5, 0.12, 0.5], () => chair(b, 0, 0, 0, { fabric: 'leather', solid: false }));
  b.solid([(x0 + DX) / 2, y0 + 0.75, z + 0.6], [2.1, 1.5, 1.2]);
}

/** Pipes, conduits and what a safety inspector wants to see on every floor. */
function services(b: Builder) {
  const { x0, x1, y0, y1, storey, floors, above, roof } = WELL, bottom = -storey * floors;
  rod(b, 'pipeRed', [x1 - 0.16, y0 + 0.16, bottom], [x1 - 0.16, y0 + 0.16, roof], 0.07, 24);
  for (let z = bottom + 1; z < roof; z += 1.6) b.cyl('stairSteel', [x1 - 0.16, y0 + 0.16, z], 0.08, 0.05, { segs: 24 });
  // A bundle of conduits climbs beside the riser.
  for (let k = 0; k < 3; k++) rod(b, k === 1 ? 'stairSteel' : 'plasticWhite', [x1 - 0.36 - k * 0.05, y0 + 0.026, bottom], [x1 - 0.36 - k * 0.05, y0 + 0.026, roof], 0.014, 10);
  for (let f = -above; f <= 0; f++) {
    const z = -f * storey;
    rod(b, 'pipeRed', [x0, y1 - 0.12, z + 2.82], [x1, y1 - 0.12, z + 2.82], 0.045, 20);
    rod(b, 'plasticWhite', [x0 + 0.05, y1 - 0.03, z + 2.6], [x0 + 0.05, LY, z + 2.6], 0.012, 10);
    // Hose reel in its cabinet, and an extinguisher on its hook.
    const cx = x0 + 0.62, cz = z + 1.42;
    b.box('pipeRed', [cx, y1 - 0.09, cz], [0.66, 0.18, 0.72], { bevel: 0.008 });
    b.box('pipeRed', [cx, y1 - 0.188, cz], [0.62, 0.016, 0.68], { bevel: 0.006 });
    b.box('duskGlass', [cx, y1 - 0.1965, cz + 0.06], [0.42, 0.002, 0.42], { bevel: 0 });
    b.box('brushed', [cx + 0.26, y1 - 0.203, cz], [0.022, 0.014, 0.12], { bevel: 0.004 });
    const ex = x1 - 0.105, ey = y1 - 0.42;
    b.lathe('pipeRed', [ex, ey, z + 0.95], [[0, 0], [0.066, 0.004], [0.074, 0.02], [0.075, 0.36], [0.066, 0.41], [0.034, 0.445], [0.022, 0.455], [0.022, 0.47], [0, 0.47]], 24);
    b.box('anthracite', [ex, ey - 0.02, z + 1.445], [0.03, 0.12, 0.035], { bevel: 0.006 });
    b.trim(() => {
      b.box('stairSteel', [ex, ey - 0.055, z + 1.475], [0.02, 0.15, 0.012], { bevel: 0.003, rot: [0.22, 0, 0] });
      tube(b, 'rubber', [[ex, ey + 0.03, z + 1.44], [ex - 0.03, ey + 0.09, z + 1.42], [ex - 0.03, ey + 0.1, z + 1.3], [ex - 0.02, ey + 0.09, z + 1.12]], 0.011, 8);
      b.cyl('paper', [ex, ey, z + 1.16], 0.0758, 0.13, { segs: 24, open: true });
      b.box('stairSteel', [x1 - 0.012, ey, z + 1.28], [0.024, 0.05, 0.16], { bevel: 0.003 });
      b.in([cx, y1 - 0.196, cz], 0, () => screws(b, around(0.62, 0.68, 0.02, 1)));
      for (const k of [-0.24, 0.24]) hinge(b, [cx - 0.315, y1 - 0.19, cz + k], 'stairSteel', 0.08);
      for (let k = 0; k < 4; k++) { const x = x0 + 0.5 + k * 1.15; b.cyl('stairSteel', [x, y1 - 0.12, z + 2.93], 0.005, 0.16, { segs: 8 }); b.cyl('stairSteel', [x, y1 - 0.12, z + 2.82], 0.049, 0.024, { segs: 24, rot: [0, Math.PI / 2, 0] }); }
      // Sprinkler heads hang from the pipe.
      for (const x of [DX - 0.6, DX + 1.5]) { b.cyl('brass', [x, y1 - 0.12, z + 2.755], 0.013, 0.05, { segs: 12 }); b.cyl('steel', [x, y1 - 0.12, z + 2.712], 0.022, 0.004, { segs: 14 }); b.cyl('drumRed', [x, y1 - 0.12, z + 2.722], 0.004, 0.018, { segs: 8 }); }
      for (let k = 0; k < 3; k++) b.box('plasticWhite', [x0 + 0.045, y1 - 0.3 - k * 0.6, z + 2.6], [0.044, 0.018, 0.034], { bevel: 0.003 });
      b.box('plasticWhite', [x0 + 0.03, y1 - 0.9, z + 2.6], [0.06, 0.13, 0.13], { bevel: 0.006 });
    });
  }
  b.trim(() => {
    // Flanges of the riser with their bolts, saddles of the conduits.
    for (let z = bottom + 1.8; z < roof; z += storey) {
      const x = x1 - 0.16, y = y0 + 0.16;
      for (const e of [-1, 1]) b.cyl('pipeRed', [x, y, z + e * 0.011], 0.115, 0.019, { segs: 28 });
      for (let k = 0; k < 6; k++) b.cyl('stairSteel', [x + 0.094 * Math.cos(k * 1.047), y + 0.094 * Math.sin(k * 1.047), z], 0.008, 0.066, { segs: 6 });
    }
    for (let z = bottom + 0.7; z < roof; z += 1.1) b.box('stairSteel', [x1 - 0.41, y0 + 0.022, z], [0.18, 0.044, 0.022], { bevel: 0.003 });
  });
  b.box('signPlate', [x1 - 0.006, y1 - 1.05, 1.62], [0.012, 0.52, 0.38], { bevel: 0.003 });
  b.label('stairPlan', [x1 - 0.013, y1 - 1.05, 1.62], [0.5, 0.36], -Math.PI / 2);
}

/** Ten steps between a floor landing at `z` and the middle landing above (side 1, right) or below (side -1, left). `open` leaves the eye free. */
function flight(b: Builder, side: number, z: number, open: boolean) {
  const inner = open ? EYE : 0.05, xa = side > 0 ? DX + inner : WELL.x0, xb = side > 0 ? WELL.x1 : DX - inner, xm = (xa + xb) / 2, w = xb - xa, xr = DX + side * (inner + 0.05);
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
  for (const k of [0.3, 0.6]) rod(b, 'stairSteel', [xr, LY, z + k], [xr, MY, z + k + side * HALF], 0.009, 8);
  // A plate along the open side keeps feet and dirt on the steps.
  if (open) b.box('stairSteel', [DX + side * (inner - 0.004), (LY + MY) / 2, z + side * HALF / 2 - 0.03], [0.008, RUN, 0.3], { bevel: 0, rot: [-side * ANGLE, 0, 0] });
  // Brackets of the rail along the wall.
  if (side > 0) b.trim(() => { for (const k of [0.08, 0.36, 0.64, 0.92]) {
    const y = LY + (MY - LY) * k, h = z + 0.9 + HALF * k;
    tube(b, 'stairSteel', [[WELL.x1 - 0.004, y, h - 0.07], [WELL.x1 - 0.045, y, h - 0.07], [WELL.x1 - 0.068, y, h - 0.05], [WELL.x1 - 0.07, y, h - 0.018]], 0.007, 8);
    b.cyl('stairSteel', [WELL.x1 - 0.004, y, h - 0.07], 0.034, 0.008, { segs: 20, rot: [0, Math.PI / 2, 0] });
  } });
  if (side > 0) rod(b, 'stairSteel', [WELL.x1 - 0.07, LY, z + 0.9], [WELL.x1 - 0.07, MY, z + 0.9 + HALF], 0.02);
  else if (!open) rod(b, 'stairSteel', [DX, LY + 0.05, z], [DX, LY + 0.05, z + 0.95], 0.03);
  // The collider is a smooth ramp along the step edges. Nobody gets to the flights over the office.
  if (!open) b.ramp([xm, (LY + MY) / 2, z + side * HALF / 2 + 0.01], [w, RUN, 0.1], -side * ANGLE);
}

/** Exit sign and emergency lights of a floor and of the middle landing over it. */
function lamps(b: Builder, z: number) {
  const y = WELL.y1, ground = z <= -WELL.storey * WELL.floors, here = z === 0, dead = z > WELL.storey;
  const lamp = (at: V3, size: V3, lens: V3, off = false) => { b.box('plasticWhite', at, size, { bevel: 0.01 }); b.box(off ? 'lensDead' : 'bulkheadLit', lens, size.map((v, i) => (Math.abs(at[i] - lens[i]) > 0.01 ? 0.004 : v - 0.05)) as V3, { bevel: 0 }); };
  b.box('plasticWhite', [DX, y - 0.04, z + 2.4], [0.38, 0.07, 0.17], { bevel: 0.006 });
  b.label('exit', [DX, y - 0.0765, z + 2.4], [0.34, 0.13]);
  const h = z + (here ? 2.45 : 2.25), x = DX - 1.05;
  lamp([x, y - 0.045, h], [0.32, 0.09, 0.12], [x, y - 0.092, h], dead);
  // The landings of the rooms have a second lamp under the slab.
  const second = !here && !ground && !dead;
  if (second) lamp([DX + 0.75, y - 1, z + 3.015], [0.62, 0.16, 0.07], [DX + 0.75, y - 1, z + 2.979]);
  const m = z + HALF + 2.2, wall = z >= 0 && z < WELL.storey * WELL.above;
  if (wall) lamp([WELL.x0 + 0.045, WELL.y0 + 0.9, m], [0.09, 0.32, 0.12], [WELL.x0 + 0.092, WELL.y0 + 0.9, m], here);
  if (!b.baking) return;
  // Larger emitters of the same total power keep the baked light free of noise.
  if (!dead) b.plane('bakeWarm', [x, y - 0.5, z + (here ? 2.6 : 2.35)], [0.9, 0.7], true);
  if (second) b.plane('bakeWarm', [DX + 0.75, y - 1, z + 2.97], [0.9, 0.7], true);
  if (wall && !here) b.plane('bakeWarm', [WELL.x0 + 0.5, WELL.y0 + 0.9, m + 0.1], [0.7, 0.7], true);
  b.wall('bakeGreen', [DX, y - 0.09, z + 2.4], [0.5, 0.25]);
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
export const floodLevel = (t: number) => { const ease = (a: number, z: number) => { const k = Math.min(1, Math.max(0, (t - a) / (z - a))); return k * k * (3 - 2 * k); }; return WATER_LEVEL.high * (1 - ease(0.8, 11)) + WATER_LEVEL.low * ease(8.5, 15.5); };
/** Share of its height that the water loses on its way through the door. */
export const WEIR = 0.15;

/** Things that float in the stairwell: [kind, x, y, yaw]. */
export const DEBRIS: [Float, number, number, number][] = [
  ['tile', WELL.x0 + 0.8, WELL.y1 - 2, 0.6], ['tile', DX + 1.5, WELL.y1 - 1.0, 1.9], ['shard', WELL.x0 + 1.9, WELL.y0 + 1.6, 0.3], ['shard', DX + 0.95, WELL.y1 - 1.9, 2.8],
  ['paper', DX - 0.5, WELL.y1 - 1.5, 0.4], ['page', DX + 0.9, WELL.y1 - 2.6, 2.2], ['paper', WELL.x0 + 0.4, WELL.y1 - 3, 1.1], ['sheaf', DX - 1.0, WELL.y1 - 2.75, 2.7], ['page', DX + 1.8, WELL.y1 - 1.75, 0.2], ['paper', DX + 0.35, WELL.y1 - 2.35, 1.8],
  ['carton', WELL.x1 - 0.7, WELL.y0 + 2.3, 0.5], ['parcel', DX - 1.75, WELL.y1 - 2.5, 1.2], ['crate', DX - 1.6, WELL.y1 - 4.4, 0.7], ['bin', DX + 0.75, WELL.y1 - 0.6, 1.3], ['cushion', DX - 1.6, WELL.y1 - 0.75, 0.25], ['sign', DX - 0.8, WELL.y1 - 0.65, 2.6],
  ['bottle', DX - 1.3, WELL.y1 - 2.4, 0.9], ['bottle', DX + 1.1, WELL.y1 - 3.3, 2.4], ['bottle', DX + 0.1, WELL.y1 - 0.55, 0.5], ['can', DX + 0.5, WELL.y1 - 1.75, 1.1], ['can', DX - 1.95, WELL.y1 - 1.6, 2.2], ['cup', DX + 0.3, WELL.y1 - 1.25, 0.2], ['cup', DX - 0.95, WELL.y1 - 1.75, 1.7], ['cup', DX - 1.2, WELL.y1 - 3.6, 2.9],
  ['plank', DX - 1.9, WELL.y1 - 3.7, 0.1], ['foam', DX - 0.7, WELL.y1 - 2.2, 0.8], ['foam', DX + 1.7, WELL.y1 - 2.5, 2.6], ['binder', DX - 0.2, WELL.y1 - 2.75, 2.0], ['folder', DX - 1.45, WELL.y1 - 3.05, 0.5], ['duck', DX - 0.3, WELL.y1 - 1.95, 2.2], ['marker', DX - 0.45, WELL.y1 - 3.3, 0.8], ['marker', DX + 1.3, WELL.y1 - 2.15, 2.1],
];
/** What the flood carries into the office, in the order in which it passes the door. */
export const CARGO: Float[] = [
  'paper', 'cup', 'bottle', 'foam', 'sign', 'page', 'can', 'binder', 'tile', 'paper', 'parcel', 'duck', 'crate', 'sheaf', 'bottle', 'shard', 'carton', 'folder', 'cup', 'cushion', 'page', 'marker', 'bin', 'paper', 'can', 'shard', 'foam', 'binder', 'plank', 'page', 'bottle', 'parcel',
];
