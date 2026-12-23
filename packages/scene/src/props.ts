import * as THREE from 'three';
import type { ObstacleKind } from './index.ts';
import { rng, type Builder, type V3 } from './builder.ts';
import type { MaterialName } from './palette.ts';
import { bezel, cable, keys, screws } from './fittings.ts';
import { tube } from './ruin.ts';

const rad = THREE.MathUtils.degToRad;

/** Upholstery: a pad with a rounded outline and swelling faces. `bend` lifts it, -1 to 1 along both sides. */
export function cushion(b: Builder, m: MaterialName, at: V3, [w, d, t]: V3, bend: (x: number, y: number) => number, rot: V3 = [0, 0, 0], { n: fine = 8, corner = 5, edge = 6 } = {}) {
  const n = [b.lean ? Math.min(fine, 10) : fine, 4, 3][b.detail], row = n + 1, pos: number[] = [], uv: number[] = [], idx: number[] = [], rim = (i: number, j: number) => i === 0 || j === 0 || i === n || j === n;
  for (const side of [1, -1]) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = Math.sin((i / n - 0.5) * Math.PI), v = Math.sin((j / n - 0.5) * Math.PI), r = Math.max(Math.abs(u), Math.abs(v)), k = r ? r / (Math.abs(u) ** corner + Math.abs(v) ** corner) ** (1 / corner) : 1, x = u * k, y = v * k;
    pos.push((x * w) / 2, (y * d) / 2, (side * t * (1 - r ** edge) ** (edge < 4 ? 0.62 : 0.45)) / 2 + bend(x, y));
    uv.push((x * w) / 2 + at[0] + at[1], (y * d) / 2);
  }
  // Both faces share the vertices of the rim, so the light runs around it.
  const id = (side: number, i: number, j: number) => (side && !rim(i, j) ? row * row : 0) + j * row + i;
  for (const side of [0, 1]) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [p, q, r, s] = [id(side, i, j), id(side, i + 1, j), id(side, i + 1, j + 1), id(side, i, j + 1)];
    if (side) idx.push(p, r, q, p, s, r); else idx.push(p, q, r, p, r, s);
  }
  b.mesh(m, pos, uv, idx, at, rot);
}

/** A closed carton that has been on the road: two flaps that rise a little at the seam, tape over it, and the sign for this side up. */
export function carton(b: Builder, at: V3, [w, d, h]: V3, yaw = 0, card: MaterialName = 'cardboard', tape: MaterialName = 'boxTape') {
  b.in(at, yaw, () => {
    b.box(card, [0, 0, (h - 0.006) / 2], [w, d, h - 0.006], { bevel: 0.004 });
    for (const s of [-1, 1]) b.box(card, [0, s * (d / 4 + 0.0005), h - 0.003], [w * 0.985, d / 2 - 0.004, 0.004], { bevel: 0.001, rot: [s * -0.006, 0, 0] });
    b.box(tape, [0, 0, h + 0.0002], [w * 0.99, 0.05, 0.0014], { bevel: 0 });
    for (const s of [-1, 1]) b.box(tape, [s * (w / 2 - 0.0006), 0, h - 0.045], [0.0024, 0.05, 0.088], { bevel: 0 });
    for (const k of [0, 1]) {
      const x = -w * 0.34 + k * 0.034, y = -d / 2 - 0.001, z = h * 0.72;
      b.mesh('anthracite', [x - 0.012, y, z, x + 0.012, y, z, x, y, z + 0.018, x - 0.0035, y, z - 0.024, x + 0.0035, y, z - 0.024, x + 0.0035, y, z, x - 0.0035, y, z], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], [0, 1, 2, 3, 4, 5, 3, 5, 6]);
    }
  });
}

/** Five-legged office chair; `yaw` 0 faces +y. */
export function chair(b: Builder, x: number, y: number, yaw: number, { fabric = 'fabric' as MaterialName, arms = true, scale = 1, solid = true } = {}) {
  b.loose(arms ? 'chair' : 'chairBare', [x, y, 0], yaw, () => {
    b.in([0, 0, 0], 0, () => {
      const fabric = 'fabric';
      // The seat falls off at the front edge; the back holds the loins and closes in around the sides.
      const seat = (x: number, y: number) => 0.014 * x * x - 0.03 * Math.max(0, y - 0.45) ** 2 / 0.3, back = (x: number, y: number) => 0.05 * x * x + 0.022 * Math.exp(-(((y - 0.35) / 0.4) ** 2)) - 0.03 * Math.max(0, -y - 0.3) ** 2;
      cushion(b, fabric, [0, 0, 0.482], [0.49, 0.47, 0.075], seat, [0, 0, 0], { n: 12 });
      b.box('plastic', [0, -0.01, 0.436], [0.4, 0.38, 0.024], { bevel: 0.01 });
      cushion(b, fabric, [0, -0.262, 0.87], [0.46, 0.57, 0.055], back, [rad(-82), 0, 0], { n: 12 });
      cushion(b, 'plastic', [0, -0.29, 0.866], [0.44, 0.545, 0.03], back, [rad(-82), 0, 0], { n: 12 });
      b.box('anthracite', [0, -0.29, 0.6], [0.075, 0.018, 0.34], { bevel: 0.006, rot: [rad(8), 0, 0] });
      b.box('anthracite', [0, -0.15, 0.43], [0.075, 0.25, 0.02], { bevel: 0.006 });
      b.trim(() => {
        // Piping where the two halves of the covers are sewn together, the lever for the height, and the knob for the back.
        const welt = (w: number, d: number, bend: (x: number, y: number) => number) => Array.from({ length: 29 }, (_, i): V3 => { const a = (i / 28) * Math.PI * 2, u = Math.cos(a), v = Math.sin(a), k = 1 / (Math.abs(u) ** 5 + Math.abs(v) ** 5) ** 0.2; return [(u * k * w) / 2, (v * k * d) / 2, bend(u * k, v * k)]; });
        b.pose([0, 0, 0.482], [0, 0, 0], () => tube(b, fabric, welt(0.494, 0.474, seat), 0.004, 5));
        b.pose([0, -0.262, 0.87], [rad(-82), 0, 0], () => tube(b, fabric, welt(0.464, 0.574, back), 0.0038, 5));
        b.cyl('anthracite', [0.2, 0.04, 0.425], 0.005, 0.16, { segs: 8, rot: [0, Math.PI / 2 - 0.12, 0] });
        b.box('plastic', [0.29, 0.04, 0.414], [0.05, 0.022, 0.009], { round: 0.004 });
        b.cyl('plastic', [0, 0.13, 0.4], 0.022, 0.05, { segs: 12, rot: [Math.PI / 2, 0, 0] });
      });
      if (arms) for (const s of [-1, 1]) {
        b.box('anthracite', [s * 0.26, -0.02, 0.59], [0.03, 0.04, 0.2]);
        b.box('plastic', [s * 0.26, 0.02, 0.7], [0.06, 0.24, 0.025], { round: 0.011 });
        b.box('anthracite', [s * 0.2, -0.02, 0.465], [0.15, 0.04, 0.02]);
      }
      b.cyl('chrome', [0, 0, 0.27], 0.024, 0.34, { segs: 16 });
      b.cyl('anthracite', [0, 0, 0.1], 0.04, 0.08, { segs: 16 });
      for (let k = 0; k < 5; k++) {
        const a = (k * 2 * Math.PI) / 5 + 0.3;
        b.box('anthracite', [0.15 * Math.cos(a), 0.15 * Math.sin(a), 0.082], [0.29, 0.036, 0.026], { bevel: 0.008, rot: [0, 0.09, a] });
        b.cyl('plastic', [0.28 * Math.cos(a), 0.28 * Math.sin(a), 0.029], 0.028, 0.045, { segs: 14, rot: [Math.PI / 2, 0, a] });
      }
      if (solid) b.solid([0, -0.05, 0.5], [0.5, 0.5, 1]);
    });
  }, { size: scale, ...(fabric !== 'fabric' && { paint: { fabric } }) });
}

/** 27-inch monitor on a desk; `facing` -1 looks towards -y. */
/** `screen` is the label that it shows; `off` can be knocked over unless it is `fixed`, and then it is `cracked`. */
export function monitor(b: Builder, x: number, y: number, facing: number, screen: 'off' | 'cracked' | string = 'off', fixed = false) {
  const yaw = facing < 0 ? 0 : Math.PI, work = (z: number) => () => {
    b.in([0, 0, -z], 0, () => {
      b.box('plastic', [0, 0.001, 1.06], [0.62, 0.026, 0.37], { bevel: 0.005 });
      bezel(b, [0, -0.0146, 1.063], [0.598, 0.337], { rim: 0.0105, chin: 0.0165 });
      b.trim(() => b.box('led', [0.285, -0.0156, 0.886], [0.006, 0.001, 0.0018], { bevel: 0 }));
      cushion(b, 'plastic', [0, 0.014, 1.06], [0.52, 0.29, 0.055], () => 0, [rad(-90), 0, 0]);
      // The arm holds a plate on the back; below it are the sockets.
      b.box('alu', [0, 0.046, 1.03], [0.1, 0.018, 0.1], { round: 0.006 });
      b.pose([0, 0.0415, 1.03], [0, 0, Math.PI], () => screws(b, [[-0.037, -0.037], [0.037, -0.037], [0.037, 0.037], [-0.037, 0.037]], { y: -0.0135, r: 0.004 }));
      b.trim(() => b.box('anthracite', [0, 0.034, 0.94], [0.2, 0.014, 0.022], { bevel: 0.002 }));
      b.box('alu', [0, 0.062, 0.895], [0.052, 0.014, 0.27], { round: 0.005, rot: [rad(-3), 0, 0] });
      b.trim(() => {
        b.cyl('anthracite', [0, 0.058, 1.03], 0.016, 0.06, { segs: 18, rot: [0, Math.PI / 2, 0] });
        b.lathe('hole', [0, 0.0545, 0.84], [[0, 0], [0.013, 0], [0.013, 0.0006]], 18, [Math.PI / 2, 0, 0]);
      });
      b.box('alu', [0, 0.06, 0.7535], [0.24, 0.19, 0.009], { round: 0.004 });
      if (screen === 'off') b.wall('screenOff', [0, -0.0145, 1.063], [0.598, 0.337]);
      else if (screen === 'cracked') {
        // The dark layer stays in its frame; the pane in front of it has a hole.
        b.wall('hole', [0, -0.0142, 1.063], [0.598, 0.337]);
        b.add('crackedGlass', new THREE.PlaneGeometry(0.598, 0.337), [0, -0.0148, 1.063], [Math.PI / 2, 0, 0]);
      } else b.label(screen, [0, -0.0146, 1.063], [0.598, 0.337]);
      // Power and picture run down behind the arm.
      for (const [k, dx] of [-0.07, 0.045].entries()) cable(b, [[dx, 0.04, 0.928], [dx * 1.05, 0.062, 0.895], [dx * 0.5, 0.082, 0.84], [dx * 0.4 + 0.02, 0.105, 0.775], [0.06 + k * 0.014, 0.135, 0.7535]], 0.0032);
    });
  };
  // A screen that shows something is screwed to its desk.
  if (screen === 'off' && !fixed) b.loose('monitor', [x, y, 0.749], yaw, work(0.749)); else b.item('monitor', () => b.in([x, y, 0], yaw, work(0)));
}

export function desk(b: Builder, x: number, y: number, facing: number) {
  b.item('desk', () => {
    b.box('laminate', [x, y + facing * 0.01, 0.735], [1.596, 0.78, 0.026], { bevel: 0.004 });
    for (const s of [-0.74, 0.74]) {
      // Two telescoping tubes on a foot with caps and glides.
      b.box('anthracite', [x + s, y, 0.25], [0.066, 0.066, 0.44], { bevel: 0.006 });
      b.box('alu', [x + s, y, 0.58], [0.054, 0.054, 0.25], { bevel: 0.005 });
      b.box('anthracite', [x + s, y, 0.713], [0.08, 0.62, 0.018], { bevel: 0.002 });
      b.box('anthracite', [x + s, y, 0.02], [0.07, 0.7, 0.024], { bevel: 0.005 });
      b.trim(() => { for (const e of [-0.32, 0.32]) b.cyl('rubber', [x + s, y + e, 0.004], 0.022, 0.008, { segs: 12 }); });
    }
    // Cable outlet: a ring with its lid.
    b.lathe('plastic', [x - 0.36, y - facing * 0.31, 0.7478], [[0.036, 0], [0.036, 0.0022], [0.033, 0.0032], [0.0305, 0.0032], [0.03, 0.0008], [0, 0.0008]], 28);
    b.box('anthracite', [x, y, 0.7], [1.42, 0.05, 0.04]);
    // Tray of folded sheet under the back edge, with what it carries.
    const ty = y - facing * 0.28;
    b.box('anthracite', [x, ty, 0.616], [1.1, 0.12, 0.003], { bevel: 0 });
    for (const s of [-1, 1]) { b.box('anthracite', [x, ty + s * 0.0585, 0.643], [1.1, 0.003, 0.055], { bevel: 0 }); b.trim(() => b.box('anthracite', [x + s * 0.4, ty, 0.695], [0.025, 0.12, 0.055], { bevel: 0.001 })); }
    b.trim(() => b.box('plasticWhite', [x + 0.12, ty, 0.638], [0.32, 0.055, 0.04], { bevel: 0.004 }));
    cable(b, [[x - 0.05, ty, 0.64], [x - 0.2, ty + 0.02, 0.63], [x - 0.42, ty - 0.02, 0.65], [x - 0.6, ty, 0.62], [x - 0.68, ty + facing * 0.1, 0.45], [x - 0.7, ty + facing * 0.16, 0.05]], 0.0045);
    b.solid([x, y, 0.4], [1.6, 0.8, 0.8]);
  });
}

/** `paint` is the colour of the glaze. What is left of the coffee has dried at the bottom, `full` or not: the cup may fall over. */
export function mug(b: Builder, x: number, y: number, z: number, paint: MaterialName, yaw: number, full = true) {
  const m = 'ceramic';
  b.loose('mug', [x, y, z], yaw, () => {
    const r = 0.042, h = 0.095;
    b.lathe(m, [0, 0, 0], [[0, 0.001], [r * 0.9, 0], [r * 0.94, 0.003], [r, h - 0.002], [r - 0.001, h], [r - 0.004, h - 0.001], [r - 0.006, 0.01], [0, 0.009]], b.detail ? 24 : 40);
    b.cyl('coffee', [0, 0, full ? 0.014 : 0.0098], r - 0.0062, 0.001, { segs: 32 });
    b.in([0, 0, h * 0.52], 0, () => b.add(m, new THREE.TorusGeometry(0.024, 0.005, b.segs(10, 4), b.segs(20, 6), Math.PI).rotateZ(-Math.PI / 2).rotateX(Math.PI / 2), [r * 0.96, 0, 0]));
  }, paint === m ? {} : { paint: { [m]: paint } });
}

export function keyboard(b: Builder, x: number, y: number, yaw = 0) {
  b.loose('keyboard', [x, y, 0.75], yaw, () => keys(b, [0.44, 0.135]));
}

/** Mouse with a wheel and the split between its buttons; rests on `z`. */
export function mouse(b: Builder, x: number, y: number, z: number, yaw = 0) {
  b.in([x, y, z], yaw, () => {
    const n = b.segs(20, 8), rows = b.segs(8, 4), pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, t = (j / rows) * (Math.PI / 2), r = Math.cos(t) ** 0.55, u = Math.cos(a), v = Math.sin(a);
      // A palm fits its back, which is higher than the buttons.
      pos.push(Math.sign(u) * Math.abs(u) ** 0.8 * 0.031 * r, Math.sign(v) * Math.abs(v) ** 0.8 * 0.054 * r, 0.001 + Math.sin(t) * (0.034 - 0.1 * v * 0.054 * r - 3.2 * (v * 0.054 * r) ** 2));
      uv.push(pos.at(-3)!, pos.at(-2)!);
      if (i && j) { const q = j * (n + 1) + i; idx.push(q - n - 2, q - n - 1, q, q - n - 2, q, q - 1); }
    }
    b.mesh('plastic', pos, uv, idx);
    b.trim(() => {
      b.box('hole', [0, 0.037, 0.0278], [0.0011, 0.024, 0.002], { bevel: 0, rot: [-0.36, 0, 0] });
      b.cyl('rubber', [0, 0.03, 0.0275], 0.0085, 0.0062, { segs: 16, rot: [0, Math.PI / 2, 0] });
    });
  });
}

export function laptop(b: Builder, x: number, y: number, yaw: number) {
  b.loose('laptop', [x, y, 0.749], yaw, () => b.in([0, 0, 0], 0, () => {
    // Closed: a base on rubber feet, the gap, and the lid.
    b.box('alu', [0, 0, 0.0062], [0.32, 0.22, 0.0085], { round: 0.0035 });
    b.trim(() => b.box('hole', [0, 0, 0.0109], [0.314, 0.214, 0.0012], { bevel: 0 }));
    b.box('alu', [0, 0, 0.0141], [0.32, 0.22, 0.0056], { round: 0.0026 });
    b.box('anthracite', [0, 0.1085, 0.0105], [0.24, 0.006, 0.0075], { bevel: 0.002 });
    b.trim(() => {
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.cyl('rubber', [sx * 0.14, sy * 0.09, 0.0015], 0.007, 0.0016, { segs: 10 });
      for (const [k, w] of [0.009, 0.013, 0.013].entries()) b.box('hole', [-0.1601, -0.07 + k * 0.022, 0.0062], [0.0008, w, 0.0032], { bevel: 0 });
    });
  }));
}

export function headphones(b: Builder, x: number, y: number, yaw: number) {
  b.loose('headphones', [x, y, 0.75], yaw, () => {
    b.in([0, 0, 0], 0, () => {
      // A sprung band with a padded inside, two steel sliders, and cups with a rolled cushion.
      const band = (m: MaterialName, radius: number, thick: number, width: number, reach: number) => {
        const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = b.segs(28, 10), k = 8;
        for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) {
          const a = Math.PI / 2 + (i / n - 0.5) * reach, t = (j / k) * 2 * Math.PI, d = radius + Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.6 * thick;
          pos.push(Math.cos(a) * d, 0.014 + Math.sin(a) * d * 1.12, 0.038 + Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** 0.5 * width);
          uv.push((i / n) * radius * reach, (j / k) * width * 4);
          if (i && j) { const q = i * (k + 1) + j; idx.push(q - k - 2, q - 1, q, q - k - 2, q, q - k - 1); }
        }
        b.mesh(m, pos, uv, idx);
      };
      band('plastic', 0.0815, 0.002, 0.014, Math.PI * 0.94);
      band('fabric', 0.0765, 0.004, 0.012, Math.PI * 0.6);
      for (const s of [-1, 1]) {
        b.box('alu', [s * 0.0815, 0.018, 0.038], [0.0022, 0.05, 0.009], { bevel: 0.0006 });
        const turn: V3 = [0, (s * Math.PI) / 2, 0];
        b.lathe('plastic', [s * 0.071, 0.004, 0.038], [[0.036, 0], [0.0375, 0.003], [0.0365, 0.009], [0.031, 0.0145], [0.021, 0.0165], [0.0195, 0.0155], [0.0185, 0.0165], [0, 0.017]], 32, turn);
        b.lathe('fabric', [s * 0.071, 0.004, 0.038], [[0.0165, -0.002], [0.0175, -0.0125], [0.0225, -0.0165], [0.0295, -0.0155], [0.0345, -0.0095], [0.0355, 0]], 32, turn);
        b.cyl('fabric', [s * 0.069, 0.004, 0.038], 0.018, 0.002, { segs: 20, rot: turn });
      }
    });
  });
}

/** Sansevieria in a pot of size `s`; the tall kind has longer blades and more of them. */
export function plant(b: Builder, x: number, y: number, z = 0, { h = 0.95, s = 1, solid = true, only }: { h?: number; s?: number; solid?: boolean; only?: 'blades' } = {}) {
  const tall = h > s * 1.02;
  b.loose(tall ? 'plantTall' : 'plant', [x, y, z], (x * 3.1 + y * 5.7) % 6.28, () => {
    const s = 1, h = tall ? 1.18 : 0.95, n = tall ? 18 : 15;
    // The rim is thick, and the wall goes down on the inside to the soil.
    if (!only) b.lathe('pot', [0, 0, 0], [[0, 0], [0.145 * s, 0], [0.15 * s, 0.01 * s], [0.17 * s, 0.43 * s], [0.166 * s, 0.44 * s], [0.158 * s, 0.43 * s], [0.155 * s, 0.4 * s], [0, 0.4 * s]]);
    if (!only) b.cyl('soil', [0, 0, 0.405 * s], 0.156 * s, 0.012);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI + b.uniform(-0.3, 0.3), r = b.uniform(0.02, 0.085) * s;
      const height = b.uniform(0.55, 1) * h, width = b.uniform(0.06, 0.085) * s, lean = b.uniform(0.02, 0.2), twist = b.uniform(-0.6, 0.6);
      const pos: number[] = [], uv: number[] = [], idx: number[] = [], color: number[] = [];
      const steps = b.segs(12, 3);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, w = width * (1 - 0.92 * t ** 2.2) * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, t * 1.4)));
        const band = 0.5 + 0.5 * Math.sin(t * height * 75 + 2.2 * Math.sin(t * 23 + k));
        const c: V3 = [0.03 + 0.06 * band, 0.07 + 0.11 * band, 0.028 + 0.035 * band], edge: V3 = [0.5, 0.45, 0.11];
        const ca = Math.cos(twist * t), sa = Math.sin(twist * t), off = lean * height * t * t;
        // Cross-section: yellow margin, green blade, slight V fold.
        [-1, -0.82, 0, 0.82, 1].forEach((u, j) => {
          const px = (u * w) / 2, py = Math.abs(u) * w * 0.12;
          pos.push(px * ca - py * sa, px * sa + py * ca + off, height * t);
          uv.push(u, t);
          color.push(...(j === 0 || j === 4 ? edge : c));
        });
        if (i) for (let j = 0; j < 4; j++) { const q = (i - 1) * 5 + j; idx.push(q, q + 1, q + 6, q, q + 6, q + 5); }
      }
      b.mesh('blades', pos, uv, idx, [r * Math.cos(a), r * Math.sin(a), 0.4 * s], [0, 0, a - Math.PI / 2], null, color);
    }
    if (solid) b.solid([0, 0, 0.4], [0.34, 0.34, 0.8]);
  }, { size: s });
}

/** Leaf cards around crown centres; normals point away from the crown, which gives the soft shading of real foliage. */
export function foliage(b: Builder, centre: V3, radius: V3, cards: number, size: number, tone: V3[], seed: number, crown?: { centre: V3; radius: V3 }) {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], color: number[] = [];
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Vector3(), n = new THREE.Vector3(), own = r() * (tone.length - 1), bend = size < 0.6 ? 0.13 : 0;
  for (let i = 0; i < cards; i++) {
    do v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); while (v.lengthSq() > 1);
    v.setLength(v.length() ** 0.5);
    q.setFromEuler(new THREE.Euler(r() * 6.3, r() * 6.3, r() * 6.3));
    const s = size * (0.6 + 0.7 * r()), hue = Math.min(tone.length - 1.001, Math.max(0, own + (r() - 0.5) * 1.3)), from = tone[Math.floor(hue)], to = tone[Math.floor(hue) + 1], base = pos.length / 3;
    // The leaves of one tuft are of nearly the same colour; the tufts differ.
    const c = from.map((x, k) => x + (to[k] - x) * (hue % 1));
    // Leaves deep inside a tree get little light; its outline as a whole, not every tuft alone, shapes the shading.
    let depth = v.length();
    n.set(v.x, v.y, v.z + 0.25).normalize();
    if (crown) {
      const out = p.set(...centre).add(new THREE.Vector3(v.x * radius[0], v.y * radius[1], v.z * radius[2])).sub(new THREE.Vector3(...crown.centre)).divide(new THREE.Vector3(...crown.radius));
      depth = Math.min(1, out.length() * 0.75 + depth * 0.25);
      n.multiplyScalar(0.6).add(out).normalize();
    }
    const shade = (crown ? 0.3 + 0.7 * depth ** 1.6 : 0.55 + 0.45 * depth) * (0.8 + 0.4 * r());
    const [tu, tv] = [Math.floor(r() * 2) / 2, Math.floor(r() * 2) / 2];
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      // Two corners bend up and two down, and the light turns across the spray: no card lies flat.
      p.set((x * s) / 2, (y * s) / 2, x * y * s * bend).applyQuaternion(q);
      pos.push(v.x * radius[0] + p.x, v.y * radius[1] + p.y, v.z * radius[2] + p.z);
      if (bend) p.multiplyScalar(0.55 / s).add(n).normalize(); else p.copy(n);
      nor.push(p.x, p.y, p.z);
      uv.push(tu + (x + 1) / 4, tv + (y + 1) / 4);
      color.push(c[0] * shade, c[1] * shade, c[2] * shade);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  b.mesh('leaves', pos, uv, idx, centre, [0, 0, 0], nor, color);
}

export const GREEN: V3[] = [[0.08, 0.14, 0.036], [0.12, 0.185, 0.045], [0.17, 0.225, 0.056], [0.22, 0.255, 0.07]];
export const AUTUMN: V3[] = [[0.35, 0.3, 0.06], [0.45, 0.33, 0.07], [0.55, 0.36, 0.08], [0.3, 0.28, 0.07]];
export const SHRUB: V3[] = [[0.06, 0.12, 0.04], [0.1, 0.16, 0.05], [0.14, 0.2, 0.06]];

export function tree(b: Builder, x: number, y: number, h: number, crown: number, { z = 0, cards = 1600, size = 0.5, seed = 1, crowns = 8, tone = GREEN, trunk = 0.5, twigs = 0 } = {}) {
  const r = rng(seed), u = (a: number, c: number) => a + (c - a) * r();
  const th = h * u(trunk - 0.05, trunk + 0.05), r0 = 0.013 * h + 0.08, bend: V3 = [u(-0.03, 0.03) * h, u(-0.03, 0.03) * h, 0];
  // The stem flares into its roots, sways a little on the way up and ends inside the crown.
  const stem = (t: number): V3 => [x + bend[0] * Math.sin(t * 2.6), y + bend[1] * Math.sin(t * 2.1), z + (th + crown * 0.7) * t];
  tube(b, 'bark', Array.from({ length: 9 }, (_, i) => stem(i / 8)), r0, b.segs(12, 5), (t) => (1 - 0.82 * t) * (1 + 0.55 * Math.exp(-t * 26)));
  const centre: V3 = [x, y, z + th + crown * 0.62], radius: V3 = [crown * 1.05, crown * 1.05, crown * 0.95], tuft = Math.ceil(cards / crowns / 3);
  for (let k = 0; k < crowns; k++) {
    // Limbs leave the stem one above the other, a golden angle apart, and curve upwards into three tufts.
    const f = (k + 0.5) / crowns, a = k * 2.4 + u(-0.3, 0.3), rise = f * 1.7 - 0.72 + u(-0.12, 0.12), flat = Math.sqrt(Math.max(0.05, 1 - rise * rise)) * u(0.5, 0.74);
    const from = stem((th * (0.78 + 0.22 * f) + crown * 0.55 * f * f) / (th + crown * 0.7)), to: V3 = [centre[0] + Math.cos(a) * flat * radius[0], centre[1] + Math.sin(a) * flat * radius[1], centre[2] + rise * 0.72 * radius[2]];
    const elbow: V3 = [from[0] + (to[0] - from[0]) * 0.55, from[1] + (to[1] - from[1]) * 0.55, from[2] + (to[2] - from[2]) * 0.34];
    tube(b, 'bark', [from, elbow, to], r0 * (0.42 - 0.16 * f), b.detail ? 3 : 7, (t) => 1 - 0.78 * t);
    for (let j = 0; j < 3; j++) {
      const q = a + (j - 1) * u(0.5, 0.9), away = j === 1 ? 0.24 : 0.3, cr = crown * u(0.27, 0.4);
      const at: V3 = [to[0] + Math.cos(q) * crown * away, to[1] + Math.sin(q) * crown * away, to[2] + crown * (j === 1 ? 0.12 : u(-0.2, 0.08))];
      tube(b, 'bark', [to, at], r0 * 0.09, 3, (t) => 1 - 0.7 * t);
      // Twigs spread through the tuft; the leaves hide where they end.
      for (let t = 0; t < twigs; t++) { const w = q + (t - (twigs - 1) / 2) * 1.5, l = cr * 0.95, root = [0, 1, 2].map((c) => to[c] + (at[c] - to[c]) * (0.45 + 0.25 * t)) as V3; b.trim(() => tube(b, 'bark', [root, [root[0] + Math.cos(w) * l * 0.5, root[1] + Math.sin(w) * l * 0.5, root[2] + l * 0.34], [root[0] + Math.cos(w + 0.3) * l, root[1] + Math.sin(w + 0.3) * l, root[2] + l * 0.45]], r0 * 0.045, 3, (s) => 1 - 0.8 * s)); }
      foliage(b, at, [cr * u(0.95, 1.25), cr * u(0.95, 1.25), cr * u(0.6, 0.85)], tuft, size, tone, seed * 40 + k * 3 + j, { centre, radius });
    }
  }
}

/** Steel bottle with a screw cap. */
export function bottle(b: Builder) {
  b.lathe('steel', [0, 0, 0], [[0, 0.002], [0.026, 0.002], [0.029, 0], [0.034, 0.003], [0.035, 0.008], [0.035, 0.172], [0.033, 0.184], [0.024, 0.202], [0.02, 0.208], [0.02, 0.214], [0, 0.214]], 30);
  b.lathe('anthracite', [0, 0, 0.2145], [[0, 0], [0.0215, 0], [0.022, 0.002], [0.022, 0.024], [0.02, 0.028], [0, 0.028]], 30);
  b.trim(() => b.lathe('anthracite', [0, 0, 0.243], [[0.013, 0], [0.013, 0.006], [0.009, 0.01], [0.005, 0.006], [0.005, 0]], 20));
}
export const plate = (b: Builder) => b.lathe('ceramic', [0, 0, 0], [[0, 0.002], [0.06, 0.002], [0.062, 0], [0.068, 0], [0.075, 0.004], [0.115, 0.016], [0.118, 0.019], [0.115, 0.0195], [0.074, 0.008], [0.066, 0.005], [0, 0.005]], 40);
/** Jar with a cork, filled to two thirds. */
export function jar(b: Builder) {
  b.lathe('tubeGlass', [0, 0, 0], [[0, 0], [0.056, 0], [0.06, 0.006], [0.06, 0.13], [0.05, 0.145], [0.0475, 0.145], [0.0572, 0.129], [0.0572, 0.007], [0.054, 0.004], [0, 0.004]], 32);
  b.cyl('coffee', [0, 0, 0.0515], 0.0565, 0.094, { segs: 32 });
  b.cyl('cork', [0, 0, 0.158], 0.05, 0.028, { segs: 32 });
}
/** Heavy glass with a thick bottom. */
export const vase = (b: Builder) => b.lathe('tubeGlass', [0, 0, 0], [[0, 0], [0.044, 0], [0.05, 0.005], [0.058, 0.06], [0.06, 0.11], [0.052, 0.17], [0.044, 0.21], [0.05, 0.26], [0.047, 0.26], [0.041, 0.21], [0.049, 0.17], [0.056, 0.11], [0.054, 0.06], [0.045, 0.024], [0, 0.02]], 36);
/** Dry grasses and a few long leaves, held together by nothing but the vase. */
export function bunch(b: Builder, z: number) {
  for (let k = 0; k < 17; k++) {
    const a = k * 2.4, lean = 0.06 + 0.17 * (((k * 7) % 17) / 17), long = 0.36 + 0.2 * (((k * 5) % 17) / 17), ear = k % 3 !== 0, steps = b.segs(9, 4), pos: number[] = [], uv: number[] = [], idx: number[] = [], color: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, out = 0.012 + lean * long * t ** 1.7, w = ear ? (t > 0.72 ? 0.0105 * Math.sin(((t - 0.72) / 0.28) * Math.PI) + 0.0014 : 0.0014) : 0.011 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) + 0.001, c: V3 = ear ? [0.34 + 0.1 * t, 0.25 + 0.07 * t, 0.12] : [0.1 + 0.08 * t, 0.15 + 0.06 * t, 0.07];
      for (const u of [-1, 1]) { pos.push(u * w, out, long * t * (1 - 0.12 * lean * t)); uv.push(u, t); color.push(...c); }
      if (i) { const q = (i - 1) * 2; idx.push(q, q + 1, q + 3, q, q + 3, q + 2); }
    }
    b.mesh('blades', pos, uv, idx, [0, 0, z], [0, 0, a], null, color);
  }
}
/** Small round table on a foot. */
export function sideTable(b: Builder) {
  b.lathe('oak', [0, 0, 0], [[0, 0.542], [0.225, 0.542], [0.246, 0.548], [0.25, 0.555], [0.246, 0.562], [0.24, 0.564], [0, 0.564]], 56);
  b.lathe('anthracite', [0, 0, 0], [[0, 0], [0.156, 0], [0.16, 0.004], [0.156, 0.01], [0.06, 0.018], [0.024, 0.034], [0.017, 0.07], [0.017, 0.49], [0.03, 0.52], [0.09, 0.534], [0.09, 0.542], [0, 0.542]], 40);
}
/** Waste-paper basket: thin steel with a rolled rim. */
export const wasteBasket = (b: Builder) => b.lathe('binMetal', [0, 0, 0], [[0, 0.016], [0.114, 0.014], [0.118, 0], [0.121, 0.012], [0.145, 0.328], [0.149, 0.331], [0.147, 0.336], [0.142, 0.332], [0.118, 0.024], [0, 0.024]], 44);

/** Paper that somebody has crumpled into a ball. */
export function crumpled(b: Builder, at: V3, r: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(r, b.detail ? 1 : 2), p = g.attributes.position;
  // The same lump at every level of detail: the shape follows from the direction.
  const dent = (x: number, y: number, z: number) => 0.9 + 0.12 * Math.sin(x * 190 + seed) * Math.cos(y * 170 - seed * 2) + 0.07 * Math.sin(z * 310 + seed * 3);
  for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], k = dent(x, y, z); p.setXYZ(i, x * k, y * k, z * k); }
  g.computeVertexNormals();
  g.setIndex([...Array(p.count).keys()]);
  b.add('paper', g, at);
}

/** Obstacles keep their footprint inside a 0.5 m cell, so the robot in the next cell never touches them. */
export function obstacle(b: Builder, kind: ObstacleKind) {
  switch (kind) {
    case 'carton': { const w = b.uniform(0.36, 0.42); return carton(b, [0, 0, 0], [w, w * 0.94, b.uniform(0.32, 0.46)], b.uniform(-0.05, 0.05)); }
    case 'stack': carton(b, [0, 0, 0], [0.41, 0.385, 0.4]); return carton(b, [0, 0, 0.402], [0.29, 0.27, 0.25], 0.3);
    case 'chair': return chair(b, 0, 0.03, b.uniform(0, 6.28), { fabric: 'fabricBlue', arms: false, scale: 0.86, solid: false });
    case 'plant': return plant(b, 0, 0, 0, { h: 0.95, solid: false });
    case 'bin': b.lathe('binMetal', [0, 0, 0], [[0, 0.004], [0.12, 0], [0.14, 0.34], [0.137, 0.34], [0.118, 0.012], [0, 0.012]]); return;
    case 'drum':
      // Two pressed flanges with a rolled rim and a hub; between them the cable lies wound in layers, one end hooked in.
      for (const s of [-1, 1]) b.lathe('drumRed', [s * 0.092, 0, 0.17], [[0.02, 0], [0.167, 0], [0.17, 0.004], [0.17, 0.014], [0.166, 0.018], [0.158, 0.016], [0.152, 0.01], [0.128, 0.01], [0.12, 0.015], [0.066, 0.015], [0.058, 0.009], [0.04, 0.009], [0.036, 0.018], [0.02, 0.018]], 44, [0, (s * Math.PI) / 2, 0]);
      b.lathe('cable', [0, 0, 0.17], Array.from({ length: 73 }, (_, i): [number, number] => [0.121 + 0.0055 * Math.abs(Math.sin((i / 72) * Math.PI * 18)) + 0.003 * Math.sin(i * 0.3), -0.09 + i * 0.0025]), 40, [0, Math.PI / 2, 0]);
      b.trim(() => {
        for (const s of [-1, 1]) {
          b.cyl('steel', [s * 0.104, 0, 0.17], 0.02, 0.016, { segs: 20, rot: [0, Math.PI / 2, 0] });
          for (let k = 0; k < 6; k++) b.cyl('hole', [s * 0.1022, 0.095 * Math.cos(k * 1.0472), 0.17 + 0.095 * Math.sin(k * 1.0472)], 0.011, 0.0112, { segs: 14, rot: [0, Math.PI / 2, 0] });
        }
      });
      return;
    case 'flipchart':
      b.box('whiteboard', [0, 0, 1.15], [0.45, 0.02, 0.72], { rot: [rad(-8), 0, 0] });
      b.box('paper', [0, -0.013, 1.15], [0.42, 0.004, 0.66], { bevel: 0, rot: [rad(-8), 0, 0] });
      for (const s of [-1, 1]) b.box('alu', [s * 0.19, -0.06, 0.75], [0.022, 0.022, 1.5], { rot: [rad(-8), 0, 0] });
      b.box('alu', [0, 0.13, 0.72], [0.022, 0.022, 1.46], { rot: [rad(6), 0, 0] });
      b.trim(() => b.pose([0, 0, 1.15], [rad(-8), 0, 0], () => {
        // The clamp that holds the pad, with its two knobs, and the ledge for the pens.
        b.box('anthracite', [0, -0.02, 0.332], [0.43, 0.014, 0.034], { round: 0.005 });
        for (const s of [-1, 1]) b.cyl('plastic', [s * 0.15, -0.033, 0.332], 0.013, 0.016, { segs: 16, rot: [Math.PI / 2, 0, 0] });
        b.box('alu', [0, -0.03, -0.352], [0.43, 0.04, 0.004], { bevel: 0.001 });
        b.box('alu', [0, -0.049, -0.345], [0.43, 0.003, 0.014], { bevel: 0.001 });
        for (const [x, m] of [[-0.09, 'plastic'], [0.02, 'bookA']] as const) b.cyl(m, [x, -0.032, -0.3425], 0.0072, 0.115, { segs: 10, rot: [0, Math.PI / 2, 0] });
      }));
  }
}
