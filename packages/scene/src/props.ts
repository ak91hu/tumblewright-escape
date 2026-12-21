import * as THREE from 'three';
import type { ObstacleKind } from './index.ts';
import { rng, type Builder, type V3 } from './builder.ts';
import type { MaterialName } from './palette.ts';
import { tube } from './ruin.ts';

const rad = THREE.MathUtils.degToRad;

/** Upholstery: a pad with a rounded outline and swelling faces. `bend` lifts it, -1 to 1 along both sides. */
function cushion(b: Builder, m: MaterialName, at: V3, [w, d, t]: V3, bend: (x: number, y: number) => number, rot: V3 = [0, 0, 0]) {
  const n = [8, 4, 2][b.detail], row = n + 1, pos: number[] = [], uv: number[] = [], idx: number[] = [], rim = (i: number, j: number) => i === 0 || j === 0 || i === n || j === n;
  for (const side of [1, -1]) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = Math.sin((i / n - 0.5) * Math.PI), v = Math.sin((j / n - 0.5) * Math.PI), r = Math.max(Math.abs(u), Math.abs(v)), k = r ? r / (Math.abs(u) ** 5 + Math.abs(v) ** 5) ** 0.2 : 1, x = u * k, y = v * k;
    pos.push((x * w) / 2, (y * d) / 2, (side * t * (1 - r ** 6) ** 0.45) / 2 + bend(x, y));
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
  b.item('chair', () => {
    b.in([x, y, 0], yaw, () => {
      // The seat falls off at the front edge; the back holds the loins and closes in around the sides.
      const seat = (x: number, y: number) => 0.014 * x * x - 0.03 * Math.max(0, y - 0.45) ** 2 / 0.3, back = (x: number, y: number) => 0.05 * x * x + 0.022 * Math.exp(-(((y - 0.35) / 0.4) ** 2)) - 0.03 * Math.max(0, -y - 0.3) ** 2;
      cushion(b, fabric, [0, 0, 0.482], [0.49, 0.47, 0.075], seat);
      b.box('plastic', [0, -0.01, 0.436], [0.4, 0.38, 0.024], { bevel: 0.01 });
      cushion(b, fabric, [0, -0.262, 0.87], [0.46, 0.57, 0.055], back, [rad(-82), 0, 0]);
      cushion(b, 'plastic', [0, -0.29, 0.866], [0.44, 0.545, 0.03], back, [rad(-82), 0, 0]);
      b.box('anthracite', [0, -0.29, 0.6], [0.075, 0.018, 0.34], { bevel: 0.006, rot: [rad(8), 0, 0] });
      b.box('anthracite', [0, -0.15, 0.43], [0.075, 0.25, 0.02], { bevel: 0.006 });
      if (arms) for (const s of [-1, 1]) {
        b.box('anthracite', [s * 0.26, -0.02, 0.59], [0.03, 0.04, 0.2]);
        b.box('plastic', [s * 0.26, 0.02, 0.7], [0.06, 0.24, 0.025], { bevel: 0.008 });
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
    }, scale);
  });
}

/** 27-inch monitor on a desk; `facing` -1 looks towards -y. */
export function monitor(b: Builder, x: number, y: number, facing: number, screen: 'off' | string = 'off') {
  b.item('monitor', () => {
    b.in([x, y, 0], facing < 0 ? 0 : Math.PI, () => {
      b.box('plastic', [0, 0, 1.06], [0.62, 0.028, 0.37]);
      cushion(b, 'plastic', [0, 0.014, 1.06], [0.52, 0.29, 0.055], () => 0, [rad(-90), 0, 0]);
      b.box('alu', [0, 0.045, 0.9], [0.06, 0.03, 0.3], { rot: [rad(-4), 0, 0] });
      b.box('alu', [0, 0.06, 0.755], [0.24, 0.19, 0.012]);
      if (screen === 'off') b.wall('screenOff', [0, -0.0145, 1.063], [0.598, 0.337]);
      else b.label(screen, [0, -0.0146, 1.063], [0.598, 0.337]);
    });
  });
}

export function desk(b: Builder, x: number, y: number, facing: number) {
  b.item('desk', () => {
    b.box('laminate', [x, y + facing * 0.01, 0.735], [1.596, 0.78, 0.026], { bevel: 0.003 });
    for (const s of [-0.74, 0.74]) {
      b.box('anthracite', [x + s, y, 0.375], [0.06, 0.06, 0.69]);
      b.box('anthracite', [x + s, y, 0.015], [0.07, 0.72, 0.03]);
    }
    b.cyl('plastic', [x - 0.36, y - facing * 0.31, 0.7495], 0.034, 0.004, { segs: 24 });
    b.box('anthracite', [x, y, 0.7], [1.42, 0.05, 0.04]);
    b.box('anthracite', [x, y - facing * 0.28, 0.64], [1.1, 0.12, 0.05], { bevel: 0.01 });
    b.solid([x, y, 0.4], [1.6, 0.8, 0.8]);
  });
}

export function mug(b: Builder, x: number, y: number, z: number, m: MaterialName, yaw: number, full = true) {
  b.item('mug', () => {
    const r = 0.042, h = 0.095;
    b.lathe(m, [x, y, z], [[0, 0.001], [r * 0.9, 0], [r * 0.94, 0.003], [r, h - 0.002], [r - 0.001, h], [r - 0.004, h - 0.001], [r - 0.006, 0.01], [0, 0.009]]);
    if (full) b.cyl('coffee', [x, y, z + h - 0.02], r - 0.0046, 0.001, { segs: 32 });
    b.in([x, y, z + h * 0.52], yaw, () => b.add(m, new THREE.TorusGeometry(0.024, 0.005, 10, 20, Math.PI).rotateZ(-Math.PI / 2).rotateX(Math.PI / 2), [r * 0.96, 0, 0]));
  });
}

export function keyboard(b: Builder, x: number, y: number, yaw = 0) {
  b.item('keyboard', () => {
    b.box('plastic', [x, y, 0.7545], [0.45, 0.14, 0.012], { rot: [0, 0, yaw] });
    b.in([x, y, 0.7615], yaw, () => b.plane('keys', [0, 0, 0], [0.436, 0.128]));
  });
}

export function laptop(b: Builder, x: number, y: number, yaw: number) {
  b.item('laptop', () => {
    b.box('alu', [x, y, 0.7565], [0.32, 0.22, 0.016], { rot: [0, 0, yaw], bevel: 0.005 });
  });
}

export function headphones(b: Builder, x: number, y: number, yaw: number) {
  b.item('headphones', () => {
    b.in([x, y, 0.75], yaw, () => {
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

export function plant(b: Builder, x: number, y: number, z = 0, { h = 0.9, s = 1, n = 15, solid = true } = {}) {
  b.item('plant', () => {
    b.lathe('pot', [x, y, z], [[0, 0], [0.145 * s, 0], [0.15 * s, 0.01 * s], [0.17 * s, 0.43 * s], [0.166 * s, 0.44 * s], [0.158 * s, 0.43 * s], [0.155 * s, 0.4 * s], [0, 0.4 * s]]);
    b.cyl('soil', [x, y, z + 0.405 * s], 0.156 * s, 0.012);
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
      b.mesh('blades', pos, uv, idx, [x + r * Math.cos(a), y + r * Math.sin(a), z + 0.4 * s], [0, 0, a - Math.PI / 2], null, color);
    }
    if (solid) b.solid([x, y, z + 0.4], [0.34 * s, 0.34 * s, 0.8]);
  });
}

/** Leaf cards around crown centres; normals point away from the crown, which gives the soft shading of real foliage. */
export function foliage(b: Builder, centre: V3, radius: V3, cards: number, size: number, tone: V3[], seed: number, crown?: { centre: V3; radius: V3 }) {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], color: number[] = [];
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Vector3(), n = new THREE.Vector3(), own = r() * (tone.length - 1);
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
      p.set((x * s) / 2, (y * s) / 2, 0).applyQuaternion(q);
      pos.push(v.x * radius[0] + p.x, v.y * radius[1] + p.y, v.z * radius[2] + p.z);
      nor.push(n.x, n.y, n.z);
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

export function tree(b: Builder, x: number, y: number, h: number, crown: number, { z = 0, cards = 1600, size = 0.5, seed = 1, crowns = 8, tone = GREEN, trunk = 0.5 } = {}) {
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
    tube(b, 'bark', [from, elbow, to], r0 * (0.42 - 0.16 * f), b.segs(7, 3), (t) => 1 - 0.78 * t);
    for (let j = 0; j < 3; j++) {
      const q = a + (j - 1) * u(0.5, 0.9), away = j === 1 ? 0.24 : 0.3, cr = crown * u(0.27, 0.4);
      const at: V3 = [to[0] + Math.cos(q) * crown * away, to[1] + Math.sin(q) * crown * away, to[2] + crown * (j === 1 ? 0.12 : u(-0.2, 0.08))];
      tube(b, 'bark', [to, at], r0 * 0.09, 3, (t) => 1 - 0.7 * t);
      foliage(b, at, [cr * u(0.95, 1.25), cr * u(0.95, 1.25), cr * u(0.6, 0.85)], tuft, size, tone, seed * 40 + k * 3 + j, { centre, radius });
    }
  }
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
      for (const s of [-1, 1]) b.cyl('drumRed', [s * 0.1, 0, 0.17], 0.17, 0.02, { segs: 40, rot: [0, Math.PI / 2, 0] });
      b.cyl('cable', [0, 0, 0.17], 0.11, 0.18, { segs: 36, rot: [0, Math.PI / 2, 0] });
      return;
    case 'flipchart':
      b.box('whiteboard', [0, 0, 1.15], [0.45, 0.02, 0.72], { rot: [rad(-8), 0, 0] });
      b.box('paper', [0, -0.013, 1.15], [0.42, 0.004, 0.66], { bevel: 0, rot: [rad(-8), 0, 0] });
      for (const s of [-1, 1]) b.box('alu', [s * 0.19, -0.06, 0.75], [0.022, 0.022, 1.5], { rot: [rad(-8), 0, 0] });
      b.box('alu', [0, 0.13, 0.72], [0.022, 0.022, 1.46], { rot: [rad(6), 0, 0] });
  }
}
