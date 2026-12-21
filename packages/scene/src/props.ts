import * as THREE from 'three';
import type { ObstacleKind } from './index.ts';
import { rng, type Builder, type V3 } from './builder.ts';
import type { MaterialName } from './palette.ts';

const rad = THREE.MathUtils.degToRad;

/** Five-legged office chair; `yaw` 0 faces +y. */
export function chair(b: Builder, x: number, y: number, yaw: number, { fabric = 'fabric' as MaterialName, arms = true, scale = 1, solid = true } = {}) {
  b.item('chair', () => {
    b.in([x, y, 0], yaw, () => {
      b.box(fabric, [0, 0, 0.48], [0.48, 0.46, 0.07], { bevel: 0.025 });
      b.box(fabric, [0, -0.25, 0.86], [0.46, 0.05, 0.56], { bevel: 0.022, rot: [rad(-8), 0, 0] });
      b.box('anthracite', [0, -0.235, 0.56], [0.05, 0.03, 0.24], { rot: [rad(-8), 0, 0] });
      if (arms) for (const s of [-1, 1]) {
        b.box('anthracite', [s * 0.26, -0.02, 0.59], [0.03, 0.04, 0.2]);
        b.box('plastic', [s * 0.26, 0.02, 0.7], [0.06, 0.24, 0.025], { bevel: 0.008 });
        b.box('anthracite', [s * 0.2, -0.02, 0.465], [0.15, 0.04, 0.02]);
      }
      b.cyl('chrome', [0, 0, 0.27], 0.024, 0.34, { segs: 16 });
      b.cyl('anthracite', [0, 0, 0.1], 0.04, 0.08, { segs: 16 });
      for (let k = 0; k < 5; k++) {
        const a = (k * 2 * Math.PI) / 5 + 0.3;
        b.box('anthracite', [0.15 * Math.cos(a), 0.15 * Math.sin(a), 0.08], [0.3, 0.04, 0.03], { rot: [0, 0, a] });
        b.cyl('plastic', [0.28 * Math.cos(a), 0.28 * Math.sin(a), 0.032], 0.03, 0.045, { segs: 14, rot: [Math.PI / 2, 0, a] });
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
      b.box('plastic', [0, 0.024, 1.06], [0.3, 0.03, 0.2], { bevel: 0.01 });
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
      b.add('plastic', new THREE.TorusGeometry(0.075, 0.007, 8, 24, Math.PI), [0, 0.02, 0.036]);
      for (const s of [-1, 1]) b.cyl('fabric', [s * 0.075, 0.01, 0.036], 0.034, 0.03, { segs: 20, rot: [0, Math.PI / 2, 0] });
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
export function foliage(b: Builder, centre: V3, radius: V3, cards: number, size: number, tone: V3[], seed: number) {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], color: number[] = [];
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < cards; i++) {
    do v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); while (v.lengthSq() > 1);
    v.setLength(v.length() ** 0.5);
    q.setFromEuler(new THREE.Euler(r() * 6.3, r() * 6.3, r() * 6.3));
    const s = size * (0.6 + 0.7 * r()), c = tone[Math.floor(r() * tone.length)], shade = (0.55 + 0.45 * v.length()) * (0.8 + 0.4 * r()), base = pos.length / 3;
    n.set(v.x, v.y, v.z + 0.25).normalize();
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

export const GREEN: V3[] = [[0.1, 0.17, 0.04], [0.16, 0.23, 0.05], [0.24, 0.29, 0.07], [0.3, 0.32, 0.08]];
export const AUTUMN: V3[] = [[0.35, 0.3, 0.06], [0.45, 0.33, 0.07], [0.55, 0.36, 0.08], [0.3, 0.28, 0.07]];
export const SHRUB: V3[] = [[0.06, 0.12, 0.04], [0.1, 0.16, 0.05], [0.14, 0.2, 0.06]];

export function tree(b: Builder, x: number, y: number, h: number, crown: number, { z = 0, cards = 1600, size = 0.5, seed = 1, crowns = 8, tone = GREEN, trunk = 0.5 } = {}) {
  const r = rng(seed), u = (a: number, c: number) => a + (c - a) * r();
  const th = h * u(trunk - 0.05, trunk + 0.05), lean: V3 = [u(-0.05, 0.05), u(-0.05, 0.05), 0];
  b.cyl('bark', [x, y, z + th / 2], 0.013 * h + 0.08, th, { r2: 0.007 * h + 0.05, segs: 10, rot: lean });
  for (let k = 0; k < crowns; k++) {
    const a = (k / crowns) * 2 * Math.PI + u(-0.4, 0.4), d = u(0.1, 0.65) * crown, cz = z + th + crown * u(0.2, 1.05), cr = crown * u(0.35, 0.6);
    const from = new THREE.Vector3(x, y, z + th * 0.85), to = new THREE.Vector3(x + Math.cos(a) * d, y + Math.sin(a) * d, cz), dir = to.clone().sub(from);
    const g = new THREE.CylinderGeometry(0.015, 0.05, dir.length(), b.segs(6, 3)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
    b.add('bark', g, from.add(to).multiplyScalar(0.5).toArray());
    foliage(b, to.toArray(), [cr * u(0.9, 1.2), cr * u(0.9, 1.2), cr * u(0.55, 0.8)], Math.ceil(cards / crowns), size, tone, seed * 10 + k);
  }
}

/** Obstacles keep their footprint inside a 0.5 m cell, so the robot in the next cell never touches them. */
export function obstacle(b: Builder, kind: ObstacleKind) {
  const carton = (w: number, h: number, z = 0, yaw = 0) => {
    b.box('cardboard', [0, 0, z + h / 2], [w, w * 0.94, h], { bevel: 0.006, rot: [0, 0, yaw] });
    b.box('boxTape', [0, 0, z + h + 0.0006], [0.05, w * 0.93, 0.0016], { bevel: 0, rot: [0, 0, yaw] });
  };
  switch (kind) {
    case 'carton': return carton(b.uniform(0.36, 0.42), b.uniform(0.32, 0.46), 0, b.uniform(-0.05, 0.05));
    case 'stack': carton(0.41, 0.4); return carton(0.29, 0.25, 0.402, 0.3);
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
