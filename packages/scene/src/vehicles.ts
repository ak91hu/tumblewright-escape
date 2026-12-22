import { rng, type Builder, type V3 } from './builder.ts';
import type { MaterialName } from './palette.ts';
import { strut, tube } from './ruin.ts';

/** Smooth sheet through a grid of points; `flip` turns its front to the other side. */
export function skin(b: Builder, m: MaterialName, rows: V3[][], flip = false) {
  const n = rows[0].length, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  rows.forEach((row, j) => row.forEach((p, i) => {
    pos.push(...p);
    uv.push(p[0] + p[1], p[2] + p[1] * 0.3);
    if (i && j) { const q = j * n + i, [a, c, d] = [q - n - 1, q - n, q - 1]; idx.push(...(flip ? [a, c, d, c, q, d] : [a, d, c, c, d, q])); }
  }));
  b.mesh(m, pos, uv, idx);
}

/** Value at `y` of a soft curve through the points [y, value]. */
function curve(points: [number, number][], y: number) {
  const i = Math.max(1, points.findIndex(([at], k) => at >= y || k === points.length - 1)), [a, v] = points[i - 1], [c, w] = points[i], t = Math.min(1, Math.max(0, (y - a) / (c - a)));
  return v + (w - v) * t * t * (3 - 2 * t);
}
const steps = (a: number, c: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((c - a) * i) / n);
const AXLE = 1.36, ARCH = 0.37, END = 2.16;
const plan = (y: number) => curve([[-END, 0.76], [-1.7, 0.885], [0, 0.9], [1.6, 0.88], [END, 0.72]], y);
const belt = (y: number) => curve([[-END, 0.88], [-1.12, 0.955], [1.05, 0.925], [1.8, 0.8], [END, 0.68]], y);
const sill = (y: number) => { const d = Math.abs(Math.abs(y) - AXLE); return d < ARCH ? 0.3 + Math.sqrt(ARCH ** 2 - d ** 2) : curve([[-END, 0.32], [-1.8, 0.24], [1.8, 0.24], [END, 0.28]], y); };
/** How far the flank steps back at each height: it curls in at the sill, has a crease below the windows and rolls over at the top. */
const FLANK: [number, number][] = [[0, 0.04], [0.06, 0.012], [0.4, 0], [0.66, 0.004], [0.71, 0.02], [0.93, 0.034], [1, 0.07]];
const flank = (s: number, y: number, t: number, out = 0): V3 => [s * (plan(y) - curve(FLANK, t) + out), y, sill(y) + (belt(y) - sill(y)) * t];

/** Car of no recognisable make. The burnt one stands on its rims, without glass; its bonnet has sprung and its roof has sunk. */
export function car(b: Builder, x: number, y: number, yaw: number, paint: MaterialName, burnt = false) {
  const near = x < 22, fine = !b.detail && near, top: MaterialName = burnt ? 'rust' : paint, dark: MaterialName = burnt ? 'burnt' : 'hole';
  const round = (c: number) => (fine ? [-1, -0.94, -0.75, -0.4, 0, 0.4, 0.75, 0.94, 1] : [-1, -0.7, 0, 0.7, 1]).map((k) => c + k * ARCH * 0.9999);
  const ys = [-END, ...(fine ? [-2.05, -1.9] : []), ...round(-AXLE), -0.9, ...(fine ? [-0.45] : []), 0, ...(fine ? [0.45] : []), 0.9, ...round(AXLE), ...(fine ? [1.9, 2.05] : []), END];
  const across = steps(-1, 1, fine ? 10 : 4);
  // Joints, springs and bolts are for the cars that the player can walk up to.
  const small = (work: () => void) => { if (near) b.trim(work); };
  b.in([x, y, burnt ? -0.12 : -0.015], yaw, () => {
    for (const s of [-1, 1]) {
      skin(b, paint, ys.map((v) => (fine ? FLANK.map(([t]) => t) : [0, 0.4, 0.71, 1]).map((t) => flank(s, v, t))), s < 0);
      if (burnt) skin(b, paint, [-0.98, 0, 0.98].map((v): V3[] => [flank(s, v, 1), [s * (plan(v) - 0.12), v, belt(v) - 0.015], [s * (plan(v) - 0.13), v, 0.32]]), s < 0);
    }
    const lid = (from: number, to: number, crown: number, rise: (v: number, u: number) => number = () => 0) => steps(from, to, fine ? 6 : 2).map((v) => across.map((u): V3 => { const p = flank(1, v, 1); return [u * p[0], v, p[2] + crown * (1 - u ** 4) + rise(v, u)]; }));
    skin(b, top, lid(1.04, END, 0.035, burnt ? (v, u) => 0.02 + 0.11 * (v - 1.04) + 0.012 * Math.sin(u * 5 + v * 4) : undefined), true);
    skin(b, paint, lid(-END, -1.08, 0.025), true);
    // Front and rear: a curved face, with lamps, grille and number plate lying on it.
    const face = (e: number, u: number, z: number, out = 0): V3 => { const t = Math.min(1, Math.max(0, (z - sill(e * END)) / (belt(e * END) - sill(e * END)))); return [u * flank(1, e * END, t)[0], e * (END + 0.1 * (1 - u ** 4) + out), z]; };
    const patch = (m: MaterialName, e: number, [u0, u1]: [number, number], [z0, z1]: [number, number], out: number) => skin(b, m, [z0, z1].map((z) => steps(u0, u1, fine ? 6 : 2).map((u) => face(e, u, z, out))), e < 0);
    for (const e of [-1, 1]) {
      const lo = sill(e * END), hi = belt(e * END);
      skin(b, paint, (fine ? [0, 0.06, 0.2, 0.5, 0.71, 0.93, 1] : [0, 0.5, 1]).map((t) => across.map((u) => face(e, u, lo + (hi - lo) * t, fine && t > 0.1 && t < 0.6 ? 0.035 : 0))), e < 0);
      for (const s of [-1, 1]) patch(burnt ? 'hole' : e > 0 ? 'lensDead' : 'lensRed', e, s > 0 ? [0.56, 0.95] : [-0.95, -0.56], [hi - 0.165, hi - 0.06], 0.004);
      patch('hole', e, [-0.5, 0.5], e > 0 ? [hi - 0.15, hi - 0.075] : [hi - 0.052, hi - 0.046], 0.004);
      small(() => { if (!burnt) patch('plasticWhite', e, [-0.32, 0.32], [e > 0 ? 0.4 : 0.6, e > 0 ? 0.51 : 0.71], 0.042); patch('hole', e, [-0.86, 0.86], [0.325, 0.36], 0.037); });
      b.box('hole', [0, e * 1.58, 0.5], [1.32, 1.02, 0.42], { bevel: 0 });
    }
    b.box(dark, [0, 0, 0.29], [1.6, 2.2, 0.08], { bevel: 0 });
    b.box(dark, [0, 1.06, 0.6], [1.5, 0.05, 0.62], { bevel: 0 });
    // Roof on its pillars.
    const dome = (lift: number) => steps(-0.64, 0.47, fine ? 6 : 2).map((v) => across.map((u): V3 => { const k = (1 - u ** 4) * (1 - ((v + 0.085) / 0.62) ** 4); return [u * 0.615, v, 1.395 + 0.045 * k - (burnt ? 0.085 * (1 - u * u) * k * (1 + 0.4 * Math.sin(v * 6 + u * 3)) : 0) + lift]; }));
    skin(b, top, dome(0), true);
    if (burnt) skin(b, paint, dome(-0.018));
    for (const s of [-1, 1]) {
      strut(b, paint, [s * 0.77, 1.09, 0.9], [s * 0.605, 0.46, 1.395], 0.045, 0.06);
      strut(b, paint, [s * 0.77, -1.12, 0.94], [s * 0.605, -0.62, 1.395], 0.045, 0.13);
      strut(b, paint, [s * 0.795, -0.1, 0.9], [s * 0.61, -0.09, 1.395], 0.035, 0.08);
      strut(b, paint, [s * 0.612, 0.48, 1.393], [s * 0.612, -0.65, 1.393], 0.035, 0.035);
      b.box(paint, [s * 0.93, 0.9, 0.985], [0.16, 0.09, 0.115], { round: 0.035 });
      if (burnt) continue;
      skin(b, 'carGlass', [[0.86, 0.905], [-0.92, 0.935]].map(([v, z], i): V3[] => [[s * 0.782, v, z], [s * 0.7, [0.6, -0.76][i], 1.16], [s * 0.617, [0.4, -0.56][i], 1.385]]), s > 0);
      small(() => { tube(b, 'rubber', [[s * 0.79, 1.02, 0.914], [s * 0.797, 0, 0.94], [s * 0.79, -1.06, 0.952]], 0.009, 5); tube(b, 'rubber', [[s * 0.62, 1.06, 0.945], [s * 0.3 - 0.12, 0.98, 1.005]], 0.007, 4); });
    }
    for (const [v, z] of [[0.475, 1.4], [-0.645, 1.4]]) strut(b, paint, [-0.6, v, z], [0.6, v, z], 0.035, 0.035);
    if (!burnt) for (const [low, high, bulge] of [[1.1, 0.48, 0.05], [-1.13, -0.65, -0.05]]) skin(b, 'carGlass', [0, 1].map((t) => steps(-1, 1, fine ? 8 : 2).map((u): V3 => [u * (0.76 - 0.155 * t), low + (high - low) * t + bulge * (1 - u * u), 0.915 + 0.48 * t])), low < 0);
    // Joints of doors, bonnet and boot; handles.
    small(() => {
      for (const s of [-1, 1]) {
        for (const v of [0.93, -0.1, -0.94]) tube(b, 'hole', steps(0.1, 0.995, 5).map((t) => flank(s, v, t, 0.0005)), 0.0045, 3);
        tube(b, 'hole', steps(-0.94, 0.93, 4).map((v) => flank(s, v, 0.1, 0.0005)), 0.0045, 3);
        for (const [from, to] of [[1.1, 2.1], [-2.1, -1.16]]) if (!burnt || from < 0) tube(b, 'hole', steps(from, to, 4).map((v) => { const p = flank(s, v, 1); return [p[0] * 0.965, v, p[2] + 0.0065] as V3; }), 0.0045, 3);
        for (const v of [0.08, -0.77]) { const p = flank(s, v, 0.8, 0.012); b.box(burnt ? 'burnt' : 'anthracite', p, [0.022, 0.17, 0.026], { round: 0.009 }); }
      }
    });
    for (const s of [-1, 1]) for (const e of [-AXLE, AXLE]) {
      const at: V3 = [s * 0.765, e, 0.31], turn: V3 = [0, (s * Math.PI) / 2, 0];
      if (!burnt) b.lathe('rubber', at, fine ? [[0.2, -0.09], [0.29, -0.1], [0.308, -0.08], [0.31, 0.06], [0.306, 0.082], [0.285, 0.1], [0.215, 0.104], [0.205, 0.09]] : [[0.31, -0.1], [0.31, 0.08], [0.205, 0.1]], fine ? 32 : 18, turn);
      b.lathe(burnt ? 'rust' : 'railSteel', at, fine || (burnt && !b.detail) ? [[0.205, -0.08], [0.19, -0.06], [0.19, 0.07], [0.207, 0.092], [0.2, 0.097], [0.185, 0.085], [0.17, 0.05], [0.1, 0.066], [0.075, 0.09], [0.035, 0.094], [0, 0.094]] : [[0.205, -0.08], [0.205, 0.094], [0.17, 0.05], [0.075, 0.09], [0, 0.094]], fine ? 28 : 16, turn);
      small(() => { for (let k = 0; k < 10; k++) { const a = k * 0.628; b.cyl('hole', [at[0] + s * 0.0575, e + 0.137 * Math.cos(a), 0.31 + 0.137 * Math.sin(a)], 0.018, 0.012, { segs: 10, rot: turn }); } });
    }
    if (!burnt) return;
    // What the fire leaves inside: frames and springs of the seats, the ring of the steering wheel, and the beads of the tyres.
    const seat = (sx: number, sy: number, w: number) => {
      const back = (u: number, v: number): V3 => [sx + u * w, sy - 0.2 * v - 0.02, 0.5 + 0.62 * v], base = (u: number, v: number): V3 => [sx + u * w, sy + 0.46 * v, 0.5 + 0.05 * v];
      for (const f of [back, base]) tube(b, 'rust', [f(-0.5, 0), f(-0.5, 0.85), f(-0.42, 1), f(0.42, 1), f(0.5, 0.85), f(0.5, 0)], 0.012, 6);
      small(() => { for (const f of [back, base]) for (let k = 1; k < 8; k++) tube(b, 'rust', steps(-0.5, 0.5, 12).map((u, i) => { const p = f(u, k / 8); return [p[0], p[1], p[2] + (i % 2 ? 0.012 : -0.012)] as V3; }), 0.0035, 3); });
    };
    seat(-0.37, -0.12, 0.46); seat(0.37, -0.12, 0.46); seat(0, -0.86, 1.2);
    tube(b, 'rust', steps(0, Math.PI * 2, 20).map((a): V3 => [-0.37 + 0.18 * Math.cos(a), 0.56 + 0.07 * Math.sin(a), 0.93 + 0.165 * Math.sin(a)]), 0.011, 6);
    tube(b, 'burnt', [[-0.37, 0.56, 0.93], [-0.37, 1.02, 0.76]], 0.02, 6);
    tube(b, 'burnt', [[-0.74, 0.92, 0.84], [0.74, 0.92, 0.84]], 0.045, 8);
    small(() => { for (const s of [-1, 1]) for (const e of [-AXLE, AXLE]) for (let k = 0; k < 4; k++) tube(b, 'rust', steps(0, Math.PI * 2, 16).map((a): V3 => [s * (0.93 + k * 0.035), e + (0.25 + k * 0.02) * Math.cos(a), 0.135 + 0.006 * k + 0.012 * Math.sin(a * 3 + k)]), 0.003, 3); });
  });
}

/** Splinters that still sit in a frame: triangles that point inwards from its edge. The frame lies across y, its front at `x`. */
export function remains(b: Builder, m: MaterialName, [x, y, z]: V3, [w, h]: [number, number], seed: number) {
  const r = rng(seed), pos: number[] = [], uv: number[] = [], idx: number[] = [], nor: number[] = [];
  const add = (p: [number, number], q: [number, number], tip: [number, number]) => { const i = pos.length / 3; for (const [u, v] of [p, q, tip]) { pos.push(x, y + u, z + v); uv.push(u, v); nor.push(Math.sign(x) || 1, 0, 0); } idx.push(i, i + 1, i + 2, i, i + 2, i + 1); };
  for (const [side, length] of [[0, w], [1, h], [2, w], [3, h]]) for (let at = 0; at < length - 0.04;) {
    const s = Math.min(length - at, 0.06 + r() * 0.24), deep = r() < 0.3 ? 0 : (0.04 + r() ** 2 * 0.42) * Math.min(1, w), a = at - length / 2, tip = a + s * (0.2 + 0.6 * r());
    const place = (u: number, v: number): [number, number] => (side === 0 ? [u, v - h / 2] : side === 2 ? [u, h / 2 - v] : side === 1 ? [w / 2 - v, u] : [v - w / 2, u]);
    if (deep) add(place(a, 0), place(a + s, 0), place(tip, deep));
    at += s;
  }
  b.mesh(m, pos, uv, idx, [0, 0, 0], [0, 0, 0], nor);
}
