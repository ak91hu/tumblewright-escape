import * as THREE from 'three';
import { rng, type Builder, type V3 } from './builder.ts';
import { AUTUMN, foliage, GREEN, SHRUB, tree } from './props.ts';
import { extrude, rocks, sag, shards, strut, tube, weeds } from './ruin.ts';
import { car, remains } from './vehicles.ts';

/**
 * The world outside, months after the collapse (tools/blender/scenes/scene_street.py). The gutted headquarters stands
 * at x < 0, the flooded boulevard and the park at x > 14.
 */
export const ENTRANCE = { x: -1.2, y: -4, w: 1.9, h: 2.5 };
export const LOBBY_DOOR: V3 = [-5.8, 1.5, 0];
export const STREET_VOLUME = { min: [-5.85, -30, 0] as V3, max: [14, 14, 5.7] as V3, res: [40, 88, 12] as V3 };
export const FIRE: V3 = [20.4, -7, 0.55];
export const BEACON: V3 = [18.4, 12, 0.87];
export const FLOOD = { x: [16.6, 38], y: [-95, 50], z: 0.075 };
/** Where the lightning leaves the clouds; far behind the park. */
export const BOLT: V3 = [240, 470, 330];
/** Burnt floors that still glow: storey, from y, to y. */
export const BURNT: [number, number, number][] = [[1, 3, 13.5], [4, 12, 22.5]];

const Y0 = -90, Y1 = 25, FLOOR = 4, FLOORS = 9, GROUND = 6, BH = GROUND + (FLOORS - 1) * FLOOR, CY = (Y0 + Y1) / 2, LEN = Y1 - Y0;
const IVY: V3[] = [[0.03, 0.06, 0.02], [0.05, 0.09, 0.03], [0.08, 0.12, 0.035]];
/** Places that loose debris must leave free: [x, y, radius]. */
const KEEP: V3[] = [[20.4, -7, 2.8], [21.2, 5, 2.8], [18.4, 12, 1.4], [20.6, 12, 1.4], [4.9, -11.5, 0.6], [4.9, 3.5, 0.6], [6.4, 1.2, 1.5], [10.5, 9, 1.7], [10.5, -24, 1.6], [12.2, -8, 0.6], [12.2, 6, 0.6]];
const clear = (x: number, y: number, s: number) => KEEP.every(([a, c, r]) => Math.hypot(x - a, y - c) > r + s) && !(x > 8.1 && x < 10.9 && y > -18.5 && y < 5) && !(x < 9 && y > -10 && y < -2.5);

export function buildStreet(b: Builder) {
  headquarters(b);
  lobby(b);
  ground(b);
  plaza(b);
  boulevard(b);
  checkpoint(b);
  ruins(b);
  vegetation(b);
}

function headquarters(b: Builder) {
  const r = rng(11);
  for (let f = 0; f < FLOORS; f++) {
    b.box('spandrel', [-0.15, CY, GROUND + f * FLOOR], [0.35, LEN, 0.55], { bevel: 0.01 });
    b.box('gutted', [-7.3, CY, GROUND + f * FLOOR], [14, LEN, 0.3], { bevel: 0 });
  }
  b.box('spandrel', [-0.15, CY, BH + 0.3], [0.4, LEN, 0.6], { bevel: 0.01 });
  b.box('gutted', [-14.5, CY, (GROUND + BH) / 2], [0.4, LEN, BH - GROUND], { bevel: 0 });
  b.box('concrete', [-24.6, CY, BH / 2], [19.8, LEN, BH], { bevel: 0 });
  for (let k = 0; k < Math.floor(LEN / 7.5); k++) for (const x of [-4, -10.5]) b.cyl('gutted', [x, Y0 + 3.75 + k * 7.5, (GROUND + BH) / 2], 0.32, BH - GROUND, { segs: 12 });
  for (let i = 0; i <= LEN / 1.5; i++) b.box('spandrel', [-0.12, Y0 + i * 1.5, GROUND + (BH - GROUND) / 2], [0.24, 0.07, BH - GROUND], { bevel: 0.005 });
  // Panes: most are whole, about a sixth is blown out, a tenth is cracked, the burnt floors have none.
  for (let f = 0; f < FLOORS - 1; f++) for (let i = 0; i < Math.floor(LEN / 1.5); i++) {
    const y = Y0 + (i + 0.5) * 1.5, burnt = BURNT.some(([s, a, c]) => s === f && y > a && y < c), u = r(), z = GROUND + (f + 0.5) * FLOOR;
    if (f < 2 && (burnt || u < 0.17) && y > -34 && y < 22) remains(b, 'facadeGlass', [-0.3, y, z], [1.43, FLOOR - 0.56], 900 + f * 100 + i);
    if (burnt || u < 0.17) continue;
    if (u < 0.26) crackedPane(b, [-0.3, y, z], 1.43, FLOOR - 0.56, u > 0.215);
    else b.wall('facadeGlass', [-0.3, y, z], [1.43, FLOOR - 0.56], Math.PI / 2);
  }
  for (const [k, [f, ya, yb]] of BURNT.entries()) {
    const z = GROUND + f * FLOOR, n = 4;
    b.label(`soot${k}`, [0.03, (ya + yb) / 2 + 0.75, z + FLOOR + 1.8], [yb - ya + 3, 4.6], Math.PI / 2);
    for (let i = 0; i < n; i++) {
      const y = ya + ((i + 0.5) * (yb - ya)) / n;
      rocks(b, 'gutted', Array.from({ length: 5 }, (): V3 => [-3 + (r() - 0.5) * 4, y + (r() - 0.5) * 2.4, 0.2 + r() * 0.25]), 40 + k * 10 + i, z + 0.15);
      b.box('ember', [-5.4 - r() * 3, y, z + 0.5], [0.8 + r(), 1.2 + r(), 0.5 + r() * 0.6], { bevel: 0.1 });
    }
  }
  // Entrance canopy: soffit panels torn off, one of them on the plaza.
  b.box('spandrel', [2, -4, GROUND - 0.2], [6.6, 16, 0.35], { bevel: 0.02 });
  for (const y of [-11.5, 3.5]) b.cyl('anthracite', [4.9, y, GROUND / 2 - 0.2], 0.15, GROUND - 0.4, { segs: 24, solid: true });
  b.trim(() => {
    // Joints between the panels of the soffit and along its edge, a gutter, and columns on plates with bolts.
    for (let k = 1; k < 11; k++) b.box('hole', [2, -12 + k * 1.455, GROUND - 0.376], [6.5, 0.014, 0.004], { bevel: 0 });
    for (const x of [0.4, 2.4, 4.2]) b.box('hole', [x, -4, GROUND - 0.376], [0.014, 15.9, 0.004], { bevel: 0 });
    for (let k = 1; k < 8; k++) b.box('hole', [5.301, -12 + k * 2, GROUND - 0.2], [0.004, 0.014, 0.33], { bevel: 0 });
    b.box('alu', [5.33, -4, GROUND - 0.03], [0.07, 16.04, 0.05], { bevel: 0.008 });
    for (const y of [-11.5, 3.5]) {
      b.box('anthracite', [4.9, y, 0.012], [0.46, 0.46, 0.024], { bevel: 0.004 });
      b.lathe('anthracite', [4.9, y, 0.024], [[0.19, 0], [0.19, 0.012], [0.155, 0.05], [0.15, 0.06]], 24);
      b.box('anthracite', [4.9, y, GROUND - 0.385], [0.42, 0.42, 0.024], { bevel: 0.004 });
      for (const e of [-1, 1]) for (const g of [-1, 1]) { b.cyl('railSteel', [4.9 + e * 0.185, y + g * 0.185, 0.034], 0.018, 0.022, { segs: 6 }); b.cyl('railSteel', [4.9 + e * 0.185, y + g * 0.185, 0.05], 0.009, 0.03, { segs: 8 }); }
    }
  });
  for (const [y, a] of [[-7.5, 0.7], [-1, 0.45]]) b.box('spandrel', [3.6, y + 0.55 * Math.sin(a), GROUND - 0.38 - 0.55 * Math.cos(a)], [1.2, 0.02, 1.1], { bevel: 0.003, rot: [a, 0, 0] });
  b.box('spandrel', [6.4, 1.2, 0.05], [1.2, 2.2, 0.03], { bevel: 0.003, rot: [0.02, -0.04, 0.3] });
  for (let k = 0; k < 5; k++) {
    const y = -11 + k * 3.6 + (r() - 0.5), l = 0.8 + 1.4 * r();
    foliage(b, [5.3, y, GROUND - 0.37 - l / 2], [0.09, 0.25, l / 2], Math.round(46 * l), 0.24, IVY, 500 + k);
  }
  for (const [k, [ya, yb, top]] of ([[-15, -9.4, 12], [6.5, 14.5, 17], [18.5, 24.5, 9]] as const).entries()) for (let s = 0; s < 6; s++) {
    const w = (yb - ya) / 6, h = top * (0.45 + 0.55 * r());
    foliage(b, [0.12, ya + w * (s + 0.5), h / 2], [0.12, w * 0.62, h / 2], Math.round(34 * h * w), 0.34, IVY, 600 + 10 * k + s);
  }
}

/** Pane whose UVs run from a whole number to the next, which is the seed of its fracture. `yaw` 90 degrees faces the street. */
function crackedPane(b: Builder, at: V3, w: number, h: number, flip = false, yaw = Math.PI / 2) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, seed = Math.abs(Math.round(at[1] * 7 + at[2] * 13)) % 61, on = (v: number) => 0.002 + 0.996 * (flip ? 1 - v : v);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, seed + on(uv.getX(i)), on(uv.getY(i)));
  b.add('crackedGlass', g, at, [Math.PI / 2, 0, yaw]);
}

function lobby(b: Builder) {
  const y0 = -40, y1 = 15, cy = (y0 + y1) / 2, len = y1 - y0, r = rng(12);
  b.box('lobbyWall', [-6, cy, GROUND / 2], [0.3, len, GROUND], { bevel: 0, solid: true });
  for (const y of [y0, y1]) b.box('lobbyWall', [-3.6, y, GROUND / 2], [4.8, 0.3, GROUND], { bevel: 0, solid: true });
  b.plane('lobbyFloor', [-3, cy, 0.01], [6, len]);
  b.plane('lobbyCeiling', [-3, cy, GROUND - 0.3], [6, len], true);
  b.box('benchWood', [-3.8, -10.2, 0.55], [1, 4.4, 1.1], { bevel: 0.03, solid: true });
  b.label('company', [-5.845, -10.2, 2.6], [3.6, 0.7], Math.PI / 2);
  b.box('plasticWhite', [-5.82, -4, 2.75], [0.06, 0.42, 0.2], { bevel: 0.006 });
  b.label('exit', [-5.785, -4, 2.75], [0.36, 0.15], Math.PI / 2);
  if (b.baking) b.wall('bakeGreen', [-5.7, -4, 2.75], [1, 0.7], Math.PI / 2);
  // Stairwell door.
  b.in([LOBBY_DOOR[0] - 0.02, LOBBY_DOOR[1], 0.01], Math.PI / 2, () => {
    b.box('fireDoor', [0, -0.01, 1.04], [0.94, 0.03, 2.06]);
    for (const s of [-1, 1]) b.box('fireDoor', [s * 0.49, -0.02, 1.06], [0.04, 0.06, 2.12]);
    b.box('fireDoor', [0, -0.02, 2.1], [1.02, 0.06, 0.04]);
    b.box('alu', [-0.38, -0.05, 1.05], [0.12, 0.02, 0.02]);
  });
  rocks(b, 'ceilingTile', Array.from({ length: 9 }, (): V3 => [-4.6 + r() * 2.6, -20 + r() * 8, 0.06 + r() * 0.12]), 13, 0.01);
  for (let k = 0; k < 7; k++) b.box('ceilingTile', [-4.8 + r() * 3, -24 + k * 5.1 + r(), 0.025], [0.6, 0.6, 0.016], { bevel: 0.002, rot: [r() * 0.03, r() * 0.03, r() * 3] });
  for (let k = 0; k < 6; k++) tube(b, 'cable', sag([-4.6 + r() * 2, -30 + k * 7, 5.7], [-4 + r() * 2, -27 + k * 7, 5.7], 0.8 + r() * 1.4), 0.008, 5);
  // Front: boards with spray paint, cracked and missing panes.
  const { x, y: ey, w, h } = ENTRANCE, d0 = ey - w / 2, d1 = ey + w / 2;
  for (let i = 0; i < Math.floor(LEN / 2.5); i++) {
    const c = Y0 + (i + 0.5) * 2.5, u = r(), near = c > -8.8 && c < 1.2;
    if (c > d0 - 1.2 && c < d1 + 1.2) continue;
    if (near || u < 0.4 || i === 30 || i === 40) b.box('plywood', [-1.05, c, 1.25], [0.02, 2.36, 2.44], { bevel: 0.002, rot: [0, 0, (r() - 0.5) * 0.02] });
    else if (u < 0.8) crackedPane(b, [x, c, GROUND / 2], 2.42, GROUND - 0.1);
  }
  for (let y = Y0; y <= Y1; y += 2.5) if (y < d0 - 0.1 || y > d1 + 0.1) b.box('anthracite', [x, y, GROUND / 2], [0.12, 0.08, GROUND], { bevel: 0.003 });
  // Boards close the bays next to the door; light only falls through the gaps between them.
  for (const [a, c] of [[d0 - 1.55, d0], [d1, d1 + 1.55]]) for (let k = 0; k < 5; k++) b.box('plywood', [x + 0.02 * (k % 2), (a + c) / 2, 0.28 + k * 0.5], [0.02, 1.5, 0.42], { bevel: 0.002, rot: [(r() - 0.5) * 0.08, 0, 0] });
  for (const y of [d0, d1]) b.box('anthracite', [x, y, GROUND / 2], [0.14, 0.1, GROUND], { bevel: 0.003 });
  b.box('anthracite', [x, ey, h + 0.05], [0.14, w, 0.1], { bevel: 0.003 });
  b.box('plastic', [x - 0.09, d1 + 0.02, 1.1], [0.03, 0.08, 0.14], { bevel: 0.006 });
  b.label('graffitiPower', [-1.036, -13.75, 1.45], [2.2, 1.1], Math.PI / 2);
  b.label('graffitiSealed', [-1.036, 11.25, 1.4], [2.2, 1], Math.PI / 2);
  b.solid([x, (-40 + d0) / 2, 1.5], [0.3, d0 + 40, 3]);
  b.solid([x, (d1 + 15) / 2, 1.5], [0.3, 15 - d1, 3]);
  b.anchor('entrance', [x - 0.1, ey, 1.15]);
}

function ground(b: Builder) {
  b.plane('paving', [6.4, -30, 0], [15.2, 120]);
  b.solid([5, -10, -0.1], [40, 90, 0.2]);
  b.box('curb', [14.05, -30, 0.06], [0.25, 120, 0.15], { bevel: 0.01 });
  b.plane('sidewalk', [15.6, -30, 0.12], [3, 120]);
  b.box('curb', [17.15, -30, 0.06], [0.25, 120, 0.15], { bevel: 0.01 });
  // The kerbs are laid from stones a metre long.
  b.trim(() => { for (const x of [14.05, 17.15]) for (let y = -26; y < 17; y++) b.box('hole', [x, y, 0.0605], [0.2505, 0.007, 0.151], { bevel: 0 }); });
  for (const x of [20.6, 33.4]) {
    b.plane('asphalt', [x, -30, 0], [7, 140]);
    for (let y = -95; y < 30; y += 6) b.box('lanePaint', [x, y, 0.003], [0.12, 3, 0.006], { bevel: 0 });
  }
  b.plane('mud', [27, -30, 0], [6, 140]);
  b.box('curb', [37.05, -30, 0.06], [0.25, 140, 0.15], { bevel: 0.01 });
  b.plane('sidewalk', [38.6, -30, 0.12], [3, 140]);
  b.plane('grass', [190, -30, 0.05], [300, 700]);
  b.plane('grass', [0, 0, -0.04], [900, 900]);
  for (const xc of [25.6, 28.4]) for (const d of [-0.7175, 0.7175]) b.box('rust', [xc + d, -30, 0.083], [0.07, 140, 0.124], { bevel: 0.005 });
}

function jersey(b: Builder, x: number, y: number, yaw: number, z: number) {
  b.in([x, y, z], yaw, () => {
    extrude(b, 'jersey', [[-0.3, 0], [0.3, 0], [0.3, 0.08], [0.2, 0.25], [0.08, 0.81], [-0.08, 0.81], [-0.2, 0.25], [-0.3, 0.08]], 2, 0.012);
    for (const s of [-0.6, 0.6]) b.box('stripeRed', [s, -0.156, 0.55], [0.32, 0.008, 0.12], { bevel: 0, rot: [-0.21, 0, 0] });
  });
}

function plaza(b: Builder) {
  const r = rng(21);
  for (let y = -40; y < 20; y += 3) {
    if (r() < 0.2) b.cyl('anthracite', [13.7, y, 0.09], 0.09, 0.9, { segs: 18, rot: [0, Math.PI / 2, (r() - 0.5) * 0.8] });
    else {
      b.lathe('anthracite', [13.4, y, 0], [[0.13, 0], [0.13, 0.03], [0.09, 0.045], [0.09, 0.86], [0.078, 0.89], [0.04, 0.9], [0, 0.9]], 18);
      b.cyl('alu', [13.4, y, 0.74], 0.0925, 0.06, { segs: 18, open: true });
    }
  }
  b.in([10.5, -24, 0], 0, () => {
    b.box('concrete', [0, 0, 0.22], [0.6, 2.4, 0.44], { bevel: 0.02 });
    for (let s = 0; s < 5; s++) b.box('benchWood', [-0.24 + s * 0.12, 0, 0.465], [0.09, 2.4, 0.04], { bevel: 0.005 });
  });
  b.solid([10.5, -24, 0.25], [0.6, 2.4, 0.5]);
  // The second bench lies on its back.
  b.in([10.5, 9, 0.3], 0.15, () => {
    b.box('concrete', [0.22, 0, 0], [0.44, 2.4, 0.6], { bevel: 0.02 });
    for (let s = 0; s < 5; s++) b.box('benchWood', [0.465, 0, -0.24 + s * 0.12], [0.04, 2.4, 0.09], { bevel: 0.005 });
  });
  b.solid([10.7, 9, 0.3], [0.6, 2.4, 0.6], 0.15);
  for (const [k, [x, y]] of ([[9.5, -16], [9.5, 2.5], [6, 14]] as const).entries()) {
    // Two cast troughs on a set-back foot, with a coping around the soil.
    b.solid([x, y, 0.3], [2, 4, 0.6]);
    b.box('anthracite', [x, y, 0.03], [1.8, 3.8, 0.06], { bevel: 0 });
    for (const s of [-1, 1]) {
      b.box('concrete', [x, y + s * 0.985, 0.28], [1.92, 1.95, 0.45], { bevel: 0.012 });
      b.box('concrete', [x + s * 0.92, y, 0.55], [0.16, 4, 0.1], { bevel: 0.014 });
      b.box('concrete', [x, y + s * 1.92, 0.55], [1.68, 0.16, 0.1], { bevel: 0.014 });
    }
    b.box('soil', [x, y, 0.55], [1.7, 3.7, 0.04], { bevel: 0 });
    foliage(b, [x, y, 0.95], [0.95, 1.85, 0.5], 620, 0.3, SHRUB, 70 + k);
    weeds(b, (q) => [x + (q() - 0.5) * 1.8, y + (q() - 0.5) * 3.8, 0.6], 420, [0.2, 0.75], 80 + k, 0.014);
  }
  // Weeds follow the joints of the paving, the kerbs and the foot of the facade.
  weeds(b, (q) => {
    if (q() < 0.55) {
      const a = 0.5 + q() * 13, c = -32 + q() * 50, off = (q() - 0.5) * 0.02;
      return q() < 0.5 ? [Math.round(a / 0.8) * 0.8 + off, c, 0] : [a, Math.round(c / 0.8) * 0.8 + off, 0];
    }
    if (q() < 0.5) return [q() * 0.5, -40 + q() * 60, 0];
    const [x, z] = ([[13.88, 0], [14.22, 0.12], [17, 0.12], [17.32, 0]] as const)[Math.floor(q() * 4)];
    return [x + (q() - 0.5) * 0.06, -45 + q() * 70, z];
  }, 9000, [0.06, 0.32], 9, 0.011);
  rocks(b, 'rubble', Array.from({ length: 150 }, (): V3 => [0.3 + r() ** 1.5 * 4.4, -18 + r() * 40, 0.03 + r() ** 2.2 * 0.26]).filter(([x, y, s]) => clear(x, y, s)), 3);
  heap(b, 2.1, -20.5, 2.1, 1.15, 61);
  heap(b, 2.3, 11.2, 2.3, 1.3, 62);
  shards(b, 'glassShard', [0, 5], [-18, 22], 1500, 5);
  for (let k = 0; k < 24; k++) {
    const x = 1 + r() * 12, y = -22 + r() * 34, rot: V3 = [(r() - 0.5) * 0.06, (r() - 0.5) * 0.06, r() * 3.1];
    if (clear(x, y, 0.3)) b.box('wetPaper', [x, y, 0.004], [0.21, 0.297, 0.001], { bevel: 0, rot });
  }
  // Concrete barriers close both ends of the plaza.
  for (const y of [-28.5, 17]) for (const [k, x] of [1.2, 3.4, 5.6, 7.8, 10, 12.2].entries()) jersey(b, x, y, k % 2 ? 0.05 : -0.04, 0);
  for (const [at, size] of [[[13.5, -7, 1], [0.2, 50, 2]], [[6, -28.5, 1], [16, 0.6, 2]], [[6, 17, 1], [16, 0.6, 2]]] as [V3, V3][]) b.solid(at, size);
}

function boulevard(b: Builder) {
  const r = rng(31);
  rocks(b, 'rubble', Array.from({ length: 60 }, (): V3 => [17.8 + r() * 5.8, -25 + r() * 35, 0.04 + r() * 0.12]).filter(([x, y, s]) => clear(x, y, s)), 4);
  // Street lamps are dark; one snapped and lies across the sidewalk.
  for (let y = -75; y < 30; y += 18) {
    if (y === -3) {
      const a = Math.PI + 0.25, p: V3 = [16.05, y - 0.03, 0.66], q: V3 = [p[0] + Math.cos(a) * 8.78, p[1] + Math.sin(a) * 8.78, 0.08];
      tube(b, 'anthracite', [p, q], 0.075, 14);
      b.box('anthracite', [q[0] - 0.2, q[1] - 0.3, 0.1], [0.7, 0.28, 0.1], { bevel: 0.02, rot: [0, -0.1, a] });
      b.cyl('anthracite', [16.2, y, 0.42], 0.085, 0.6, { segs: 16 });
      b.solid([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0.2], [8.8, 0.3, 0.5], a);
      continue;
    }
    b.cyl('anthracite', [16.2, y, 4.5], 0.08, 9, { r2: 0.06, segs: 12 });
    b.box('anthracite', [16.9, y, 8.95], [1.6, 0.12, 0.1]);
    b.box('anthracite', [17.6, y, 8.88], [0.7, 0.28, 0.1], { bevel: 0.02 });
  }
  // Overhead line: the tram pushed one pole over, its wire snapped and trails in the water.
  const poles = [-80, -55, -30, -5, 20];
  for (const y of poles) b.in([24.1, y, 0], 0, () => {
    const lean = y === -5 ? 0.19 : 0, arm: V3 = [Math.sin(lean) * 6.9, 0, Math.cos(lean) * 6.9];
    tube(b, 'anthracite', [[0, 0, 0], [Math.sin(lean) * 7.6, 0, Math.cos(lean) * 7.6]], 0.12, 14);
    strut(b, 'anthracite', arm, [arm[0] + 4.2 * Math.cos(lean), 0, arm[2] - 4.2 * Math.sin(lean)], 0.08, 0.08);
  });
  for (const xc of [25.6, 28.4]) for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i], c = poles[i + 1];
    if (xc === 25.6 && a === -30) tube(b, 'cable', [...sag([xc, a, 6.4], [xc + 0.3, -9, 2], 0.6), [xc + 0.6, -7.5, 0.08], [xc + 0.9, -4, 0.08]], 0.012, 5);
    else tube(b, 'cable', sag([xc, a, 6.4], [xc, c, 6.4], a === -5 ? 0.9 : 0.18), 0.012, 5);
  }
  // Tram stop with a caved-in roof.
  b.box('anthracite', [27, 34, 2.45], [1.6, 6, 0.1], { bevel: 0.01, rot: [0.09, 0.06, 0] });
  for (const y of [31.1, 36.9]) b.box('anthracite', [27.75, y, 1.2], [0.08, 0.08, 2.35]);
  b.box('benchWood', [27.45, 34, 0.45], [0.4, 2.4, 0.06], { bevel: 0.01 });
  weeds(b, (q) => {
    const x = 24.2 + q() * 5.6, y = -60 + q() * 110;
    return (x > 24.3 && x < 27.8 && y > 0.5 && y < 31.5) || (x > 25.9 && y > 30.8 && y < 37.2) ? undefined : [x, y, 0];
  }, 12000, [0.25, 0.85], 10, 0.016);
  tram(b);
  car(b, 20.4, -7, 0.14, 'burnt', true);
  car(b, 21.2, 5, -0.24, 'carBlue');
  car(b, 11, 29, 0.66, 'carWhite');
  // The queue out of the city never moved again.
  car(b, 32.6, -13.5, 0.09, 'carWhite');
  car(b, 34.6, -4.2, -0.05, 'burnt', true);
  car(b, 33.1, 5.6, 0.31, 'carBlue');
  car(b, 23.2, -21, -0.5, 'carWhite');
  // Broken skyline; some of its floors burn.
  for (const [k, [x, w, h]] of ([[-30, 40, 22], [18, 26, 15], [52, 34, 19]] as const).entries()) {
    const y = 135 + 6 * k;
    b.box('farBuilding', [x, y, h / 2], [w, 18, h], { bevel: 0 });
    for (const c of [1, 3]) b.box('farBuilding', [x - w / 2 + ((c + 0.5) * w) / 4, y, h + 1 + r()], [(w / 4) * (0.5 + 0.4 * r()), 18, 2 + r() * 2], { bevel: 0 });
    for (let f = 1; f < Math.floor(h / 3.5); f++) {
      b.box('farWindow', [x, y - 9.02, f * 3.5], [w, 0.05, 1.3], { bevel: 0 });
      for (let s = 0; s < w / 3 - 1; s++) if (r() < (f > 1 ? 0.12 : 0.05)) b.box('fireWindow', [x - w / 2 + (s + 0.5) * 3, y - 9.06, f * 3.5], [2.6, 0.04, 1.2], { bevel: 0 });
    }
  }
  b.add('farBuilding', new THREE.CylinderGeometry(52, 46, 24, 40).rotateX(Math.PI / 2), [115, 120, 12]);
}

/** Derailed articulated tram with smashed windows. */
function tram(b: Builder) {
  const L = 28, gap = 0.5, len = (L - 2 * gap) / 3, r = rng(23);
  b.in([26, 16, 0.03], 0.024, () => {
    for (let s = 0; s < 3; s++) {
      const yc = -L / 2 + len / 2 + s * (len + gap), nw = Math.floor(len / 1.85);
      b.box('tramPaint', [0, yc, 1.86], [2.36, len, 2.92], { bevel: 0.14 });
      b.box('tramGrey', [0, yc, 0.36], [2.28, len - 0.4, 0.32], { bevel: 0.03 });
      b.box('tramGrey', [0, yc, 3.48], [1.5, 3.2, 0.34], { bevel: 0.05 });
      for (const side of [-1, 1]) for (let w = 0; w < nw; w++) {
        const wy = yc - len / 2 + ((w + 0.5) * len) / nw;
        const door = (s === 1 && w === 1) || (s === 2 && w === 2), z = door ? 1.42 : 2.05, width = door ? 1.3 : len / nw - 0.26, h = door ? 2.1 : 1.15, open = door ? side < 0 && s === 1 : r() < 0.3;
        b.box(open ? 'hole' : 'carGlass', [side * 1.186, wy, z], [0.02, width, h], { bevel: 0.004 });
        if (open) remains(b, 'carGlass', [side * 1.199, wy, z], [width, h], 700 + s * 20 + w * 2 + side);
        // Rubber around every pane; the doors have two leaves with a seal between them.
        b.trim(() => {
          for (const e of [-1, 1]) {
            b.box('rubber', [side * 1.188, wy + e * (width / 2 + 0.014), z], [0.034, 0.036, h + 0.06], { bevel: 0.008 });
            b.box('rubber', [side * 1.188, wy, z + e * (h / 2 + 0.014)], [0.034, width, 0.036], { bevel: 0.008 });
          }
          if (door) { b.box('rubber', [side * 1.194, wy, z], [0.03, 0.05, h], { bevel: 0.006 }); for (const e of [-1, 1]) b.box('tramPaint', [side * 1.192, wy + e * 0.33, 0.72], [0.026, 0.56, 0.66], { bevel: 0.006 }); }
        });
      }
      // Panels below the windows, a rail along the roof, and the covers of the bogies.
      b.trim(() => {
        for (const side of [-1, 1]) {
          for (const z of [1.27, 0.72]) b.box('hole', [side * 1.1805, yc, z], [0.003, len - 0.34, 0.007], { bevel: 0 });
          for (let k = 1; k < nw; k++) b.box('hole', [side * 1.1805, yc - len / 2 + (k * len) / nw, 1], [0.003, 0.006, 0.54], { bevel: 0 });
          b.box('tramGrey', [side * 1.13, yc, 3.27], [0.05, len - 0.3, 0.035], { bevel: 0.01 });
          for (const e of [-1, 1]) b.cyl('railSteel', [side * 1.06, yc + e * (len / 2 - 1.4), 0.33], 0.3, 0.12, { segs: 28, rot: [0, Math.PI / 2, 0] });
        }
      });
      if (s < 2) b.box('rubber', [0, yc + len / 2 + gap / 2, 1.85], [2.2, gap + 0.1, 2.7], { bevel: 0.02 });
    }
    const n = -L / 2, pz = 3.69, py = -L / 2 + len * 1.5 + gap;
    b.box('tramPaint', [0, n - 0.35, 1.78], [2.3, 0.9, 2.76], { bevel: 0.32 });
    crackedPane(b, [0, n - 0.815, 2.1], 1.45, 1.1, false, 0);
    b.box('hole', [0, n - 0.81, 2.78], [1.2, 0.03, 0.18]);
    for (const x of [-0.55, 0.55]) b.box('lensDead', [x, n - 0.805, 0.98], [0.26, 0.03, 0.11], { bevel: 0.01 });
    b.box('tramGrey', [0, py, pz], [1, 1.2, 0.08], { bevel: 0.01 });
    for (const x of [-0.35, 0.35]) {
      strut(b, 'railSteel', [x, py - 0.5, pz + 0.04], [x * 0.4, py + 0.55, pz + 0.32], 0.04, 0.04);
      strut(b, 'railSteel', [x * 0.4, py + 0.55, pz + 0.32], [x, py - 0.2, pz + 0.52], 0.03, 0.03);
    }
    b.box('railSteel', [0, py - 0.2, pz + 0.54], [1.6, 0.06, 0.04], { bevel: 0.005 });
  });
}

function checkpoint(b: Builder) {
  const r = rng(41);
  for (const [x, yaw, dy, z] of [[15.4, 0, 0, 0.12], [18.4, 0.03, 0, 0], [20.6, -0.02, 0.08, 0], [23, 0.5, 1, 0]]) jersey(b, x, 12 + dy, yaw, z);
  for (let row = 0; row < 3; row++) for (let k = 0; k < 4 - row; k++) b.box('sandbag', [14.6 + (k + row * 0.5) * 0.58, 13.4, 0.23 + row * 0.2], [0.55, 0.34, 0.2], { bevel: 0.07, rot: [0, (r() - 0.5) * 0.1, (r() - 0.5) * 0.16] });
  tube(b, 'railSteel', Array.from({ length: 620 }, (_, i): V3 => {
    const t = i / 620, a = t * Math.PI * 2 * 42, x = 14.8 + t * 7;
    return [x, 10.6 + 0.42 * Math.cos(a), (x < 17 ? 0.12 : 0) + 0.44 + 0.42 * Math.sin(a)];
  }), 0.005, 4);
  for (const x of [15.4, 16.6]) b.box('anthracite', [x, 11.35, 1.06], [0.05, 0.05, 1.88]);
  b.box('plasticWhite', [16, 11.31, 1.6], [1.3, 0.02, 0.8]);
  b.label('evacuation', [16, 11.298, 1.6], [1.28, 0.78]);
  b.cyl('beacon', BEACON, 0.07, 0.12, { segs: 24 });
  b.in([20.2, 25, 0], 3, () => {
    b.box('anthracite', [0, 0.1, 0.85], [0.9, 7.8, 0.25], { bevel: 0.01 });
    b.box('olive', [0, 3, 2.15], [2.45, 1.9, 2], { bevel: 0.06 });
    b.box('carGlass', [0, 3.96, 2.65], [2.1, 0.03, 0.8]);
    b.box('anthracite', [0, 4.05, 1.05], [2.4, 0.2, 0.3], { bevel: 0.02 });
    b.box('olive', [0, -1.4, 1.35], [2.5, 6.6, 0.3], { bevel: 0.03 });
    b.box('tarp', [0, -1.4, 2.6], [2.5, 6.6, 2.2], { bevel: 0.15 });
    for (const wy of [3, -0.6, -2.4]) for (const x of [-1.05, 1.05]) b.cyl('rubber', [x, wy, 0.55], 0.55, 0.42, { segs: 28, rot: [0, Math.PI / 2, 0] });
  });
}

/** Mound of broken slabs, the large ones at the bottom. */
function heap(b: Builder, x: number, y: number, radius: number, height: number, seed: number) {
  const r = rng(seed);
  for (let layer = 0; layer < 4; layer++) {
    const t = layer / 4;
    rocks(b, 'rubble', Array.from({ length: 26 - layer * 5 }, (): V3 => {
      const a = r() * 6.3, d = Math.sqrt(r()) * radius * (1 - t * 0.85);
      return [x + Math.cos(a) * d, y + Math.sin(a) * d, radius * (0.08 + 0.17 * r()) * (1 - t * 0.35)];
    }), seed * 10 + layer, t * height * 0.8);
  }
  b.solid([x, y, height / 2], [radius * 1.7, radius * 1.7, height]);
}

/** Frame of an office block after the fires: floors broken off on one side, columns that carry nothing, a few panes and beds of embers. */
function block(b: Builder, x: number, y: number, [w, d]: [number, number], floors: number, seed: number, yaw: number) {
  const r = rng(seed), H = 3.7, bays = Math.round(w / 3.6), bay = w / bays;
  b.in([x, y, 0], yaw, () => {
    const end = Array.from({ length: floors + 1 }, (_, f) => Math.max(1, bays - Math.max(0, Math.round((f / floors) ** 1.6 * bays * 0.8 + (r() - 0.4) * 1.6))));
    for (let f = 1; f <= floors; f++) {
      const z = f * H, last = end[f], width = last * bay - r() * 1.4, floor = -w / 2 + width / 2;
      b.box('concrete', [floor, 0, z], [width, d, 0.34], { bevel: 0 });
      b.box('spandrel', [floor, -d / 2 - 0.1, z + 0.12], [width, 0.2, 0.9], { bevel: 0 });
      // The slab beyond hangs down on its steel.
      const fall = 0.5 + r() * 0.8, l = 1.6 + r() * 2.2, edge = -w / 2 + width;
      b.box('concrete', [edge + (Math.cos(fall) * l) / 2, (r() - 0.5) * d * 0.4, z - (Math.sin(fall) * l) / 2], [l, d * (0.25 + 0.3 * r()), 0.3], { bevel: 0, rot: [0, fall, 0] });
      for (let k = 0; k < 7; k++) {
        const at = (k / 6 - 0.5) * d * 0.95, q = 0.6 + r() * 1.5, drop = r() * 1.3;
        tube(b, 'rust', [[edge - 0.1, at, z], [edge + q * 0.6, at + (r() - 0.5) * 0.4, z - drop * 0.25], [edge + q, at + (r() - 0.5) * 0.8, z - drop]], 0.03, 3);
      }
      for (let k = 0; k <= bays; k++) {
        // Beyond the last whole bay some columns still stand, as long as there is a floor under them.
        const stump = k <= last ? 1 : (f === 1 || k <= end[f - 1]) && r() < 0.6 ? 0.25 + 0.5 * r() : 0;
        if (stump) for (const s of [-1, 1]) b.box('concrete', [-w / 2 + k * bay, s * (d / 2 - 0.5), (f - 1) * H + (H * stump) / 2], [0.5, 0.5, H * stump], { bevel: 0 });
        if (k < last - 0.5 && r() < 0.62) b.box(r() < 0.5 ? 'farWindow' : 'gutted', [-w / 2 + (k + 0.5) * bay, -d / 2 + 0.05, z - H / 2 + 0.1], [bay - 0.3, 0.08, H - 1], { bevel: 0 });
      }
      b.box('gutted', [-w / 2 + width * 0.4, d * 0.25, z - H / 2], [width * 0.7, 0.3, H], { bevel: 0 });
      if (r() < 0.4) b.box('ember', [-w / 2 + width * (0.25 + 0.5 * r()), -d * 0.12, z + 0.4], [1.4 + r() * 2.6, 1.2 + r() * 2, 0.5 + r() * 0.5], { bevel: 0 });
    }
    for (const s of [-1, 1]) b.box('gutted', [-w / 2 + 0.2, s * d * 0.3, (floors * H) / 2], [0.35, d * 0.35, floors * H], { bevel: 0 });
    rocks(b, 'rubble', Array.from({ length: 70 }, (): V3 => { const t = r(); return [w / 2 - 5 + (r() - 0.35) * 14, -d / 2 + 1 - (1 - t) * 7 + r() * d * t, 0.4 + r() ** 2 * 1.7]; }), seed + 1);
  });
}

function ruins(b: Builder) {
  block(b, 5, 66, [25, 15], 11, 71, -0.05);
  block(b, 57, 66, [30, 16], 8, 72, 0.16);
}

function vegetation(b: Builder) {
  for (const [k, y] of [-46, -8, 6, 20].entries()) {
    tree(b, 12.2, y, 11, 3.8, { cards: 3900, size: 0.36, seed: 40 + k, crowns: 11, tone: k % 2 ? GREEN : AUTUMN });
    b.solid([12.2, y, 1], [0.5, 0.5, 2]);
  }
  for (let k = 0, y = -81; y < 70; k++, y += 9) tree(b, 39.5, y, b.uniform(13, 17), 5, { cards: 1300, size: 0.62, seed: 60 + k, crowns: 9, tone: k % 3 ? GREEN : AUTUMN });
  for (let k = 0; k < 40; k++) tree(b, b.uniform(45, 95), b.uniform(-40, 44), b.uniform(14, 20), b.uniform(4.5, 6.5), { cards: 300, size: 1.25, seed: 100 + k, crowns: 7, tone: b.random() < 0.65 ? GREEN : AUTUMN });
  for (let k = 0; k < 26; k++) tree(b, b.uniform(98, 150), b.uniform(-30, 140), b.uniform(18, 24), b.uniform(6, 8), { cards: 160, size: 2.1, seed: 200 + k, crowns: 5, tone: b.random() < 0.6 ? GREEN : AUTUMN });
  for (let k = 0; k < 14; k++) tree(b, -12 + k * 5.5, b.uniform(86, 104), b.uniform(14, 19), b.uniform(5, 7), { cards: 240, size: 1.5, seed: 300 + k, crowns: 6, tone: b.random() < 0.7 ? GREEN : AUTUMN });
}

/** Branched leader of the lightning: polylines of points with a relative thickness. */
export function boltPaths(seed: number): { points: V3[]; radius: number }[] {
  const r = rng(seed), out: { points: V3[]; radius: number }[] = [], gauss = (s: number) => (r() + r() + r() - 1.5) * s * 1.15;
  const channel = (from: V3, steps: number, radius: number, depth: number, drift: number) => {
    let [x, y, z] = from;
    const points: V3[] = [[x, y, z]];
    for (let i = 0; i < steps && z > 0; i++) {
      x += drift + gauss(5.4); y += gauss(3.4); z -= 3 + 4.5 * r();
      points.push([x, y, z]);
      if (depth < 2 && r() < 0.08) channel([x, y, z], 8 + Math.floor(r() * 15), radius * 0.45, depth + 1, r() < 0.5 ? -2.2 : 2.2);
    }
    out.push({ points, radius });
  };
  channel([BOLT[0] + (r() - 0.5) * 160, BOLT[1], BOLT[2]], 120, 0.62, 0, 0);
  return out;
}
