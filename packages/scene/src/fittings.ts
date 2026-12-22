import type { Builder, V3 } from './builder.ts';
import type { MaterialName } from './palette.ts';
import { tube } from './ruin.ts';

/** The small things that hold real furniture and machines together. All of them stand in a frame whose front faces -y. */

/** Domed screws with a socket, all in one mesh; points are [x, z] on the plane at `y`. */
export function screws(b: Builder, pts: [number, number][], { y = 0, r = 0.0045, m = 'steel' as MaterialName } = {}) {
  const n = 8, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  // Radius, height and slope of the rings, from the plate up over the dome into the socket.
  const rings = [[1, 0, 0.85], [0.8, 0.42, 0.5], [0.5, 0.5, 0.1], [0.42, 0.05, -0.9]];
  for (const [x, z] of pts) {
    const first = pos.length / 3;
    rings.forEach(([q, h, s], i) => { for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), l = Math.hypot(s, 1);
      pos.push(x + c * q * r, y - h * r, z + d * q * r); nor.push((c * s) / l, -1 / l, (d * s) / l); uv.push(x + c * r, z + d * r);
      if (i) { const p = first + i * n + k, e = first + i * n + ((k + 1) % n); idx.push(p - n, e - n, p, p, e - n, e); }
    } });
    for (let k = 1; k < n - 1; k++) { const p = first + (rings.length - 1) * n; idx.push(p, p + k, p + k + 1); }
  }
  b.trim(() => b.mesh(m, pos, uv, idx, [0, 0, 0], [0, 0, 0], nor));
}
/** Screw places along the edge of a panel of w x h metres around the origin. */
export const around = (w: number, h: number, inset = 0.022, along = 0): [number, number][] => {
  const x = w / 2 - inset, z = h / 2 - inset, out: [number, number][] = [[-x, -z], [x, -z], [x, z], [-x, z]];
  for (let k = 1; k <= along; k++) { const t = -z + (2 * z * k) / (along + 1); out.push([-x, t], [x, t]); }
  return out;
};

/** A folded sheet of metal, held by screws. */
export function sheet(b: Builder, m: MaterialName, at: V3, [w, h]: [number, number], yaw: number, { t = 0.012, along = -1, fold = 0.0035 } = {}) {
  b.in(at, yaw, () => { b.box(m, [0, -t / 2, 0], [w, t, h], { bevel: fold }); if (along >= 0) screws(b, around(w, h, 0.022, along), { y: -t }); });
}

/** Louvres pressed out of a sheet: a dark slot under every hood. */
export function vent(b: Builder, m: MaterialName, [x, y, z]: V3, w: number, n: number, pitch = 0.026) {
  b.trim(() => { for (let k = 0; k < n; k++) {
    const h = z + (k - (n - 1) / 2) * pitch;
    b.wall('hole', [x, y - 0.0006, h - pitch * 0.2], [w - 0.008, pitch * 0.42]);
    b.box(m, [x, y - 0.0042, h + pitch * 0.16], [w, 0.0022, pitch * 0.56], { bevel: 0.0008, rot: [-0.42, 0, 0] });
  } });
}

/** Bar handle on two posts, with room for the fingers. */
export function pull(b: Builder, [x, y, z]: V3, length: number, { upright = false, m = 'alu' as MaterialName, reach = 0.03, thick = 0.011 } = {}) {
  const o = length / 2 - thick * 1.3;
  b.box(m, [x, y - reach, z], upright ? [thick, thick, length] : [length, thick, thick], { bevel: thick * 0.3 });
  b.trim(() => { for (const s of [-o, o]) b.box(m, [x + (upright ? 0 : s), y - reach / 2, z + (upright ? s : 0)], [thick * 0.8, reach, thick * 0.8], { bevel: 0.001 }); });
}

/** Hinge with three knuckles; the pin stands upright. */
export function hinge(b: Builder, [x, y, z]: V3, m: MaterialName = 'steel', length = 0.07) {
  b.trim(() => { for (const k of [-1, 0, 1]) b.cyl(m, [x, y - 0.005, z + (k * length) / 3], 0.0062, length / 3 - 0.0012, { segs: 10 }); });
}

/** Gland that lets a cable through a sheet, facing up. */
export function gland(b: Builder, at: V3, r = 0.013) {
  b.trim(() => {
    b.cyl('anthracite', [at[0], at[1], at[2] + 0.005], r * 1.35, 0.01, { segs: 6 });
    b.lathe('plastic', at, [[r, 0.01], [r, 0.02], [r * 0.62, 0.028], [0, 0.028]], 14);
  });
}

/** Cable through the given points, rounded at the corners. */
export function cable(b: Builder, pts: V3[], r = 0.004, m: MaterialName = 'cable') {
  const n = 5, out: V3[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p, q, s, t] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let k = 0; k < n; k++) { const u = k / n; out.push([0, 1, 2].map((c) => 0.5 * (2 * q[c] + (s[c] - p[c]) * u + (2 * p[c] - 5 * q[c] + 4 * s[c] - t[c]) * u * u + (3 * q[c] - p[c] - 3 * s[c] + t[c]) * u ** 3)) as V3); }
  }
  out.push(pts.at(-1)!);
  b.trim(() => tube(b, m, out, r, 7));
}

/** The front of a screen: a frame that stands a little proud of the glass. `at` is the centre of the glass. */
export function bezel(b: Builder, [x, y, z]: V3, [w, h]: [number, number], { rim = 0.012, chin = 0.012, lip = 0.0014, m = 'plastic' as MaterialName } = {}) {
  const y0 = y - lip / 2 + 0.002, d = lip + 0.004;
  b.trim(() => {
    for (const s of [-1, 1]) b.box(m, [x + s * (w / 2 + rim / 2), y0, z + (rim - chin) / 2], [rim, d, h + rim + chin], { bevel: 0.0009 });
    b.box(m, [x, y0, z + h / 2 + rim / 2], [w, d, rim], { bevel: 0.0009 });
    b.box(m, [x, y0, z - h / 2 - chin / 2], [w, d, chin], { bevel: 0.0009 });
  });
}

/** Lines of print, and bars of a code: flat rectangles [x, z, w, h] on the plane at `y`. */
export function print(b: Builder, rects: [number, number, number, number][], y: number, m: MaterialName = 'anthracite') {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const [i, [x, z, w, h]] of rects.entries()) { pos.push(x, y, z, x + w, y, z, x + w, y, z + h, x, y, z + h); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
  b.trim(() => b.mesh(m, pos, uv, idx));
}

/** Ring binder. The spine looks to -y; `at` is the middle of its foot. */
export function binder(b: Builder, m: MaterialName, [w, d, h]: V3) {
  const t = 0.003;
  for (const s of [-1, 1]) b.box(m, [s * (w / 2 - t / 2), 0, h / 2], [t, d, h], { bevel: 0.0012 });
  b.box(m, [0, -d / 2 + t / 2, h / 2], [w - 0.001, t, h], { bevel: 0.0012 });
  b.box('paper', [w * 0.06, 0.004, h * 0.48], [w * 0.62, d - 0.04, h * 0.93], { bevel: 0.0015 });
  b.box('paper', [0, -d / 2 - 0.0003, h * 0.64], [w * 0.66, 0.0008, h * 0.42], { bevel: 0 });
  print(b, [[-w * 0.2, h * 0.76, w * 0.4, 0.006], [-w * 0.2, h * 0.7, w * 0.3, 0.004], [-w * 0.2, h * 0.67, w * 0.36, 0.004]], -d / 2 - 0.0009);
  b.trim(() => {
    b.lathe('chrome', [0, -d / 2 + 0.0003, h * 0.22], [[0.0145, 0], [0.013, 0.0022], [0.0105, 0.0022], [0.0095, 0]], 18, [Math.PI / 2, 0, 0]);
    b.cyl('hole', [0, -d / 2 - 0.0002, h * 0.22], 0.0098, 0.0006, { segs: 14, rot: [Math.PI / 2, 0, 0] });
  });
}

/** Bound book: two boards, a spine and the pages between them. The spine looks to -y. */
export function book(b: Builder, m: MaterialName, [w, d, h]: V3) {
  const t = Math.min(0.0025, w * 0.14);
  for (const s of [-1, 1]) b.box(m, [s * (w / 2 - t / 2), 0, h / 2], [t, d, h], { bevel: 0.0008 });
  b.box(m, [0, -d / 2 + 0.001, h / 2], [w - 0.0005, 0.003, h], { bevel: 0.0008 });
  b.box('paper', [0, 0.001, h / 2], [w - 2 * t, d - 0.007, h - 0.008], { bevel: 0 });
}

/** Strokes of the letters on a grid of 4 x 6, for the caps of a keyboard. */
const STROKES: Record<string, string> = {
  A: '0026 2640 1333', B: '0006 0636 3603 0333 3330 3000', C: '4610 1005 0546 0040', D: '0006 0626 2644 4442 4220 2000', E: '0006 0646 0333 0040', F: '0006 0646 0333', G: '4606 0600 0040 4043 4323', H: '0006 4046 0343', I: '2026', J: '4641 4110 1001', K: '0006 0246 1340', L: '0600 0040', M: '0006 0623 2346 4640', N: '0006 0640 4046',
  O: '0006 0646 4640 4000', P: '0006 0646 4643 4303', Q: '0006 0646 4640 4000 2240', R: '0006 0646 4643 4303 1340', S: '4606 0603 0343 4340 4000', T: '0646 2620', U: '0600 0040 4046', V: '0620 2046', W: '0610 1024 2430 3046', X: '0046 0640', Y: '0623 4623 2320', Z: '0646 4600 0040',
};
const ROWS = ['##############', '#QWERTYUIOP###', '#ASDFGHJKL###', '#ZXCVBNM####', '###_####'];

/** Keyboard with separate caps, centred on the origin and resting on z = 0. */
export function keys(b: Builder, [w, d]: [number, number]) {
  b.box('plastic', [0, 0, 0.005], [w, d, 0.01], { bevel: 0.0028 });
  b.box('anthracite', [0, 0, 0.0102], [w - 0.012, d - 0.012, 0.0006], { bevel: 0 });
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], ink: [number, number, number, number][] = [], pw = (w - 0.014) / 15, pd = (d - 0.014) / ROWS.length;
  const seen: number[] = [];
  ROWS.forEach((row, j) => {
    // The odd widths of a real row: its first and last cap, and the space bar.
    const wide = 15 - row.length, y = d / 2 - 0.007 - (j + 0.5) * pd;
    let x = -w / 2 + 0.007;
    [...row].forEach((c, i) => {
      const units = c === '_' ? 1 + wide : j === 4 ? 1 : i === 0 ? 1 + wide * 0.4 : i === row.length - 1 ? 1 + wide * 0.6 : 1, a = x + 0.0008, e = x + units * pw - 0.0008, y0 = y - pd / 2 + 0.0008, y1 = y + pd / 2 - 0.0008, t = 0.0016, z0 = 0.0105, z1 = 0.0142 + (4 - j) * 0.00025;
      x += units * pw;
      // Four slanted sides and a top that dips a little towards the finger.
      const ring = (q: number, z: number): V3[] => [[a + q, y0 + q, z], [e - q, y0 + q, z], [e - q, y1 - q * 0.6, z], [a + q, y1 - q * 0.6, z]];
      const low = ring(0, z0), high = ring(t, z1);
      if (!b.detail) for (let k = 0; k < 4; k++) { const n = pos.length / 3; for (const p of [low[k], low[(k + 1) % 4], high[(k + 1) % 4], high[k]]) { pos.push(...p); uv.push(p[0], p[1]); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
      const n = pos.length / 3;
      for (const p of high) { pos.push(...p); uv.push(p[0], p[1]); }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      if (STROKES[c]) for (const s of STROKES[c].split(' ')) seen.push(a + t + 0.0024, y1 - 0.0068, z1 + 0.0001, ...[...s].map(Number));
      else if (c !== '_') ink.push([a + t + 0.0022, y1 - 0.0052, Math.min(0.006, (units - 0.6) * pw * 0.5), 0.0007]);
    });
  });
  b.mesh('plastic', pos, uv, idx);
  const at: number[] = [], tri: number[] = [], flat: number[] = [], line = (x0: number, y0: number, x1: number, y1: number, z: number, t: number) => {
    const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / l) * t, ny = ((x1 - x0) / l) * t, n = at.length / 3;
    at.push(x0 - nx, y0 - ny, z, x1 - nx, y1 - ny, z, x1 + nx, y1 + ny, z, x0 + nx, y0 + ny, z); flat.push(0, 0, 1, 0, 1, 1, 0, 1); tri.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (let i = 0; i < seen.length; i += 7) { const [x, y, z, a, c, e, f] = seen.slice(i, i + 7), u = 0.0008; line(x + a * u, y + c * u, x + e * u, y + f * u, z, 0.00022); }
  for (const [x, y, l, t] of ink) line(x, y, x + l, y, 0.0154, t / 2);
  b.trim(() => b.mesh('plasticWhite', at, flat, tri));
}

/** Suspended ceiling: tiles in a grid of rails that hang a little lower. `phase` is a crossing of the rails, so that the lamps fill whole fields. */
export function ceiling(b: Builder, [ax, bx, ay, by]: [number, number, number, number], h: number, [px, py]: [number, number]) {
  const w = bx - ax, d = by - ay, cx = (ax + bx) / 2, cy = (ay + by) / 2, first = (lo: number, p: number) => p + Math.ceil((lo - p) / 0.6 + 0.02) * 0.6;
  b.plane('ceiling', [cx, cy, h], [w, d], true, [px, py]);
  if (!b.baking) b.trim(() => {
    for (let x = first(ax, px); x < bx - 0.01; x += 0.6) b.box('plasticWhite', [x, cy, h - 0.004], [0.024, d, 0.0085], { bevel: 0.0012 });
    for (let y = first(ay, py); y < by - 0.01; y += 0.6) b.box('plasticWhite', [cx, y, h - 0.004], [w, 0.024, 0.0078], { bevel: 0.0012 });
  });
}

/** Rubber between the panes and their frame, and here and there a sash that opens. `posts` are the places of the uprights along the front at `x`. */
export function glazing(b: Builder, x: number, posts: number[], h: number, sash: (bay: number) => boolean = () => false) {
  b.trim(() => {
    for (let i = 1; i < posts.length; i++) {
      const a = posts[i - 1] + 0.03, c = posts[i] - 0.03, cy = (a + c) / 2, w = c - a, z0 = 0.1, z1 = h - 0.1;
      if (w < 0.2) continue;
      for (const [y, s] of [[a, 1], [c, -1]]) b.box('rubber', [x - 0.016, y + s * 0.006, h / 2], [0.03, 0.012, z1 - z0], { bevel: 0.003 });
      for (const [z, s] of [[z0, 1], [z1, -1]]) b.box('rubber', [x - 0.016, cy, z + s * 0.006], [0.03, w, 0.012], { bevel: 0.003 });
      if (!sash(i)) continue;
      for (const [y, s] of [[a, 1], [c, -1]]) b.box('anthracite', [x - 0.05, y + s * 0.03, h / 2], [0.05, 0.054, z1 - z0 - 0.008], { bevel: 0.004 });
      for (const [z, s] of [[z0, 1], [z1, -1]]) b.box('anthracite', [x - 0.05, cy, z + s * 0.03], [0.05, w - 0.116, 0.054], { bevel: 0.004 });
      // Handle: a plate with a lever that points down.
      b.box('alu', [x - 0.079, c - 0.03, 1.12], [0.008, 0.026, 0.075], { bevel: 0.002 });
      b.cyl('alu', [x - 0.092, c - 0.03, 1.135], 0.0085, 0.022, { segs: 14, rot: [0, Math.PI / 2, 0] });
      b.box('alu', [x - 0.105, c - 0.03, 1.082], [0.011, 0.019, 0.125], { round: 0.0045 });
      for (const z of [0.5, h - 0.5]) b.cyl('alu', [x - 0.078, a + 0.004, z], 0.0075, 0.09, { segs: 12 });
    }
  });
}
