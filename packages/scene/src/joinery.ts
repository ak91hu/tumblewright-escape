import type { Builder, V3 } from './builder.ts';
import { around, screws } from './fittings.ts';
import type { MaterialName } from './palette.ts';
import { cushion } from './props.ts';
import { tube } from './ruin.ts';

const turn = Math.PI / 2;
/** A closed line around a pad: where two pieces of cloth are sewn together. */
const welt = (w: number, d: number, z: (x: number, y: number) => number, k = 5, n = 44) => Array.from({ length: n + 1 }, (_, i): V3 => {
  const a = (i / n) * Math.PI * 2, u = Math.cos(a), v = Math.sin(a), s = 1 / (Math.abs(u) ** k + Math.abs(v) ** k) ** (1 / k);
  return [(u * s * w) / 2, (v * s * d) / 2, z(u * s, v * s)];
});

/** Thread that comes up and goes down again beside a seam: every stitch is a piece of its own. */
function stitches(b: Builder, m: MaterialName, path: V3[], pitch = 0.011, r = 0.0009) {
  let rest = pitch / 2;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 1; i < path.length; i++) {
    const [a, c] = [path[i - 1], path[i]], l = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) || 1, d = c.map((v, k) => (v - a[k]) / l) as V3;
    // Two directions across the thread.
    const s: V3 = Math.abs(d[2]) < 0.9 ? [d[1], -d[0], 0] : [1, 0, 0], n = Math.hypot(...s) || 1, u = s.map((v) => v / n) as V3, v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    for (; rest < l; rest += pitch) {
      const from = pos.length / 3, half = pitch * 0.33;
      // Four rings of four corners, thin at both ends.
      for (const [t, w] of [[-1, 0.25], [-0.6, 1], [0.6, 1], [1, 0.25]]) for (let k = 0; k < 4; k++) {
        const o = [0, 1, 2].map((q) => u[q] * Math.cos(k * turn) + v[q] * Math.sin(k * turn));
        for (let q = 0; q < 3; q++) { pos.push(a[q] + d[q] * (rest + t * half) + o[q] * r * w); nor.push(o[q]); }
        uv.push(t * half, k * r);
      }
      for (let g = 0; g < 3; g++) for (let k = 0; k < 4; k++) { const p = from + g * 4 + k, q = from + g * 4 + ((k + 1) % 4); idx.push(p, q, p + 4, q, q + 4, p + 4); }
    }
    rest -= l;
  }
  b.mesh(m, pos, uv, idx, [0, 0, 0], [0, 0, 0], nor);
}

/** Box cushion: a firm border, a swelling cover with the dents of whoever sat there, piping along both seams, and buttons. */
function boxCushion(b: Builder, m: MaterialName, at: V3, [w, d, t]: V3, rot: V3, dents: [number, number, number, number][], buttons: [number, number][] = []) {
  const bend = (x: number, y: number) => 0.016 * (1 - x * x * 0.6) * (1 - y * y * 0.6) - dents.reduce((s, [px, py, r, deep]) => s + deep * Math.exp(-((x - px) ** 2 + (y - py) ** 2) / (r * r)), 0) + 0.0022 * Math.sin(x * 9 + y * 4) * (1 - Math.abs(x) ** 3), edge = t * 0.27;
  b.pose(at, rot, () => {
    b.box(m, [0, 0, 0], [w - 0.012, d - 0.012, t * 0.62], { round: 0.02 });
    for (const s of [-1, 1]) {
      cushion(b, m, [0, 0, s * edge], [w - 0.004, d - 0.004, t * 0.44], (x, y) => (s > 0 ? bend(x, y) * Math.max(0, 1 - Math.max(Math.abs(x), Math.abs(y)) ** 6) : 0), [0, 0, 0], { n: 18, corner: 9 });
      b.trim(() => { tube(b, m, welt(w, d, () => s * edge, 9), 0.0042, 5); stitches(b, 'threadPale', welt(w + 0.0005, d + 0.0005, () => s * (edge - 0.011), 9)); });
    }
    b.trim(() => { for (const [x, y] of buttons) b.sphere(m, [(x * w) / 2, (y * d) / 2, edge + t * 0.22 + bend(x, y) + 0.001], 0.0125, [1, 1, 0.45], 12); });
  });
}

/** Sofa for two; the back stands towards +y. */
export function sofa(b: Builder, m: MaterialName = 'felt2') {
  b.item('sofa', () => {
    for (const x of [-0.86, 0.86]) for (const y of [-0.28, 0.4]) { b.cyl('oak', [x, y, 0.082], 0.014, 0.13, { r2: 0.021, segs: 18 }); b.cyl('brass', [x, y, 0.01], 0.0135, 0.02, { segs: 18 }); }
    b.box('oak', [0, 0.06, 0.158], [1.86, 0.78, 0.035], { round: 0.006 });
    b.box(m, [0, 0.05, 0.235], [1.7, 0.8, 0.13], { round: 0.03 });
    // Shell of the back, leaning, with a rolled upper edge.
    b.pose([0, 0.435, 0.52], [-0.11, 0, 0], () => { b.box(m, [0, 0, 0], [1.76, 0.13, 0.66], { round: 0.055, steps: 4 }); b.trim(() => { for (const y of [-0.066, 0.066]) tube(b, m, [[-0.83, y * 0.86, 0.305], [-0.4, y * 0.88, 0.308], [0.4, y * 0.88, 0.308], [0.83, y * 0.86, 0.305]], 0.0036, 5); }); });
    for (const s of [-1, 1]) {
      b.pose([s * 0.935, 0.045, 0.39], [0, s * 0.045, 0], () => {
        b.box(m, [0, 0, 0], [0.15, 0.88, 0.45], { round: 0.068, steps: 5 });
        // The seam that runs around the front of the arm, and the one along its outer side.
        b.trim(() => { tube(b, m, Array.from({ length: 33 }, (_, i): V3 => { const a = (i / 32) * Math.PI * 2; return [0.045 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.5, -0.4295, 0.195 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.42]; }), 0.0036, 5); });
      });
      boxCushion(b, m, [s * 0.428, -0.045, 0.375], [0.842, 0.7, 0.155], [0.012, 0, 0], [[-s * 0.1, 0.05, 0.52, 0.024], [s * 0.5, -0.5, 0.3, 0.006]]);
      boxCushion(b, m, [s * 0.424, 0.292, 0.645], [0.832, 0.44, 0.145], [turn - 0.24, 0, 0], [[-0.52, 0.1, 0.13, 0.021], [0, 0.1, 0.13, 0.021], [0.52, 0.1, 0.13, 0.021], [0, -0.7, 0.6, 0.012]], [[-0.52, 0.1], [0, 0.1], [0.52, 0.1]]);
    }
    // A double seam along the front of the base, and the maker's tag in the side of a cushion.
    b.trim(() => { for (const z of [0.206, 0.216]) stitches(b, 'threadPale', [[-0.8, -0.3512, z], [0.8, -0.3512, z]]); b.box('accent', [0.853, -0.2, 0.352], [0.012, 0.034, 0.02], { bevel: 0.0006 }); });
    // Two loose cushions, one of them slumped against the arm.
    for (const [at, rot, c] of [[[-0.66, 0.07, 0.65], [turn - 0.42, 0.16, 0.5], 'matTeal'], [[0.6, 0.045, 0.65], [turn - 0.5, -0.22, -0.32], 'accent']] as const) b.pose([...at] as V3, [...rot] as V3, () => {
      const z = (x: number, y: number) => 0.012 * x * y - 0.01 * Math.exp(-(x * x + (y - 0.6) ** 2) * 6);
      cushion(b, c, [0, 0, 0], [0.42, 0.42, 0.17], z, [0, 0, 0], { n: 16, corner: 4, edge: 2.4 });
      b.trim(() => tube(b, c, welt(0.424, 0.424, z, 4), 0.004, 6));
    });
  });
  b.solid([0, 0.06, 0.4], [2.02, 0.9, 0.8]);
}

/** Round coffee table: a top with a turned edge on a cast foot. */
export function coffeeTable(b: Builder) {
  b.lathe('oak', [0, 0, 0], [[0, 0.405], [0.31, 0.405], [0.348, 0.415], [0.359, 0.426], [0.36, 0.431], [0.356, 0.435], [0, 0.435]], 64);
  b.lathe('anthracite', [0, 0, 0], [[0, 0], [0.226, 0], [0.23, 0.004], [0.229, 0.01], [0.2, 0.0165], [0.09, 0.026], [0.045, 0.05], [0.03, 0.1], [0.027, 0.3], [0.034, 0.37], [0.09, 0.396], [0.15, 0.4], [0.15, 0.405], [0, 0.405]], 48);
}

/** Bar stool with a sewn seat, a gas spring and a ring for the feet. */
export function barStool(b: Builder, x: number, y: number) {
  b.loose('barStool', [x, y, 0], 0, () => b.in([0, 0, 0], 0, () => {
    b.lathe('chrome', [0, 0, 0], [[0, 0], [0.198, 0], [0.202, 0.004], [0.198, 0.011], [0.11, 0.022], [0.045, 0.036], [0.03, 0.055], [0.028, 0.42], [0.02, 0.424], [0.02, 0.66], [0.06, 0.7], [0.12, 0.716], [0.12, 0.724], [0, 0.724]], 40);
    b.trim(() => { tube(b, 'chrome', Array.from({ length: 37 }, (_, i): V3 => [0.155 * Math.cos((i / 36) * 6.2832), 0.155 * Math.sin((i / 36) * 6.2832), 0.3]), 0.009, 10); for (let k = 0; k < 3; k++) tube(b, 'chrome', [[0.028 * Math.cos(k * 2.094), 0.028 * Math.sin(k * 2.094), 0.27], [0.15 * Math.cos(k * 2.094), 0.15 * Math.sin(k * 2.094), 0.3]], 0.006, 8); });
    b.lathe('fabric', [0, 0, 0.724], [[0, 0], [0.158, 0], [0.178, 0.012], [0.184, 0.03], [0.178, 0.05], [0.162, 0.061], [0.12, 0.063], [0.05, 0.057], [0, 0.056]], 40);
    b.trim(() => { tube(b, 'fabric', welt(0.369, 0.369, () => 0.753, 2), 0.0034, 5); b.cyl('anthracite', [0.09, 0, 0.7], 0.005, 0.14, { segs: 8, rot: [0, turn, 0] }); });
    b.solid([0, 0, 0.4], [0.34, 0.34, 0.8]);
  }));
}

/** Bands and hairlines of frosted film at eye level, so that nobody runs into the glass. */
export function film(b: Builder, x: number, y: number, w: number, z = 1.35) {
  b.box('frost', [x, y, z], [w, 0.0012, 0.2], { bevel: 0 });
  for (const s of [-1, 1]) [[0.125, 0.026], [0.155, 0.018], [0.181, 0.012], [0.203, 0.007], [0.222, 0.004]].forEach(([at, h]) => b.box('frost', [x, y, z + s * at], [w, 0.0012, h], { bevel: 0 }));
}

/** Tubular grip on both sides of a pane, on round standoffs. */
function grips(b: Builder, x: number, z: number, length: number) {
  for (const s of [-1, 1]) {
    b.cyl('brushed', [x, s * 0.062, z], 0.0125, length, { segs: 22 });
    b.trim(() => { for (const e of [-1, 1]) {
      b.cyl('brushed', [x, s * 0.032, z + e * (length / 2 - 0.09)], 0.0085, 0.056, { segs: 16, rot: [turn, 0, 0] });
      b.cyl('brushed', [x, s * 0.0085, z + e * (length / 2 - 0.09)], 0.0175, 0.006, { segs: 24, rot: [turn, 0, 0] });
      b.cyl('anthracite', [x, s * 0.062, z + e * (length / 2 + 0.001)], 0.0105, 0.004, { segs: 22 });
    } });
  }
}

/** Leaf of a glass door with its hinge at the origin, opening along +x: rails at head and foot, pivots, a lock, long grips, film and seals. */
export function glassLeaf(b: Builder, w: number, h: number) {
  const x = w / 2, z0 = 0.1, z1 = h - 0.07;
  b.box('glass', [x, 0, (z0 + z1) / 2], [w - 0.02, 0.01, z1 - z0], { bevel: 0 });
  for (const e of [0.0105, w - 0.0105]) b.box('glassEdge', [e, 0, (z0 + z1) / 2], [0.0012, 0.0102, z1 - z0], { bevel: 0 });
  film(b, x, -0.0062, w - 0.02);
  for (const [z, t] of [[0.0565, 0.097], [h - 0.041, 0.066]]) {
    b.box('brushed', [x, 0, z], [w - 0.016, 0.034, t], { round: 0.003 });
    b.trim(() => { for (const s of [-1, 1]) { b.box('rubber', [x, s * 0.0085, z + (z < 1 ? t / 2 + 0.0015 : -t / 2 - 0.0015)], [w - 0.02, 0.006, 0.004], { bevel: 0 }); b.box('anthracite', [x + s * (w / 2 - 0.0085), 0, z], [0.0025, 0.033, t - 0.002], { bevel: 0.001 }); } });
  }
  b.trim(() => {
    for (const z of [0.004, h - 0.004]) b.cyl('steel', [0.055, 0, z], 0.014, 0.012, { segs: 18 });
    b.box('rubber', [w - 0.006, 0, h / 2], [0.007, 0.012, h - 0.18], { bevel: 0.002 });
    b.box('rubber', [x, 0, 0.0045], [w - 0.03, 0.01, 0.007], { bevel: 0.002 });
  });
  grips(b, w - 0.1, 1.12, 0.78);
  // The lock sits in the foot rail's twin at hand height.
  b.box('brushed', [w - 0.056, 0, 0.6], [0.088, 0.036, 0.13], { round: 0.004 });
  b.trim(() => { for (const s of [-1, 1]) { b.cyl('brass', [w - 0.056, s * 0.019, 0.585], 0.0085, 0.006, { segs: 18, rot: [turn, 0, 0] }); b.box('hole', [w - 0.056, s * 0.0222, 0.585], [0.0016, 0.0006, 0.009], { bevel: 0 }); } b.in([w - 0.056, -0.018, 0.6], 0, () => screws(b, around(0.088, 0.13, 0.012), { r: 0.003 })); });
}

/** Leaf of a wooden door between two rooms, hinge at the origin, opening along -x. */
export function oakLeaf(b: Builder, w: number, h: number) {
  const x = -w / 2, zm = h / 2 + 0.008;
  b.box('oak', [x, 0, zm], [w - 0.012, 0.045, h - 0.018], { bevel: 0.003 });
  for (const s of [-1, 1]) {
    // Routed lines with metal inlays divide the face; a plate takes the kicks.
    for (const z of [0.62, 1.42]) b.box('brushed', [x, s * 0.0224, z], [w - 0.014, 0.001, 0.006], { bevel: 0 });
    b.trim(() => { for (const z of [0.62, 1.42]) for (const e of [-1, 1]) b.box('hole', [x, s * 0.0226, z + e * 0.0042], [w - 0.014, 0.0004, 0.0018], { bevel: 0 }); });
    b.box('brushed', [x, s * 0.0232, 0.155], [w - 0.05, 0.0016, 0.24], { bevel: 0.0006 });
    const hx = LEVER.x - w;
    b.cyl('brushed', [hx, s * 0.0265, LEVER.z], 0.0265, 0.008, { segs: 32, rot: [turn, 0, 0] });
    b.cyl('brushed', [hx, s * 0.0265, 0.965], 0.0265, 0.008, { segs: 32, rot: [turn, 0, 0] });
    b.trim(() => {
      b.in([x, s * 0.024, 0.155], s < 0 ? 0 : Math.PI, () => screws(b, around(w - 0.05, 0.24, 0.014, 0), { r: 0.0035 }));
      b.cyl('brass', [hx, s * 0.0312, 0.968], 0.008, 0.003, { segs: 18, rot: [turn, 0, 0] });
      b.box('hole', [hx, s * 0.0329, 0.968], [0.0015, 0.0005, 0.0085], { bevel: 0 });
    });
  }
  b.trim(() => {
    for (const z of [0.28, 1.05, 1.84]) for (const k of [-1, 0, 1]) b.cyl('steel', [0.002, 0.026, z + k * 0.034], 0.0075, 0.0325, { segs: 14 });
    b.box('brushed', [0.0062 - w, 0, 1.01], [0.0016, 0.024, 0.22], { bevel: 0 });
    b.box('rubber', [x, 0.0235, h - 0.006], [w - 0.02, 0.006, 0.006], { bevel: 0.002 });
  });
  // Door closer on the side of the room behind; its arm moves, see closerArm.
  b.box('cabinetGrey', [-0.24, 0.047, h - 0.075], [0.23, 0.045, 0.055], { round: 0.006 });
  b.trim(() => { b.cyl('steel', [-0.17, 0.047, h - 0.045], 0.011, 0.014, { segs: 14 }); for (const e of [-1, 1]) b.cyl('steel', [-0.24 + e * 0.1155, 0.047, h - 0.075], 0.012, 0.003, { segs: 18, rot: [0, turn, 0] }); });
}
/** Where the lever of the oak door sits: distance to the free edge, height. */
export const LEVER = { x: 0.075, z: 1.05 };
/** Both handles of the oak door on one spindle, with the spindle as the origin. */
export function oakLever(b: Builder) {
  for (const s of [-1, 1]) {
    tube(b, 'brushed', [[0, s * 0.028, 0], [0, s * 0.055, 0], [0.004, s * 0.066, 0], [0.016, s * 0.071, 0], [0.07, s * 0.072, 0], [0.128, s * 0.069, -0.001]], 0.0095, 14);
    b.trim(() => { b.sphere('brushed', [0.128, s * 0.069, -0.001], 0.0095, [0.6, 1, 1], 12); b.cyl('steel', [0, s * 0.031, 0], 0.013, 0.004, { segs: 20, rot: [turn, 0, 0] }); });
  }
}
/** The two links of a door closer, each with its joint at the origin and lying along +x. */
export const CLOSER = { main: 0.27, fore: 0.3 };
export function closerArm(b: Builder, link: keyof typeof CLOSER) {
  const l = CLOSER[link], z = link === 'main' ? 0 : 0.007;
  b.box('steel', [l / 2, 0, z], [l, link === 'main' ? 0.024 : 0.016, 0.005], { bevel: 0.0012 });
  for (const e of [0, l]) b.cyl('steel', [e, 0, z], 0.014, 0.0055, { segs: 20 });
  b.trim(() => { b.cyl('brushed', [l, 0, z + 0.004], 0.007, 0.006, { segs: 6 }); if (link === 'fore') b.box('cabinetGrey', [l, 0, z - 0.012], [0.05, 0.03, 0.016], { bevel: 0.002 }); });
}

/** Lining of a doorway in a wall towards -y: a mitred frame, a seal and a strike plate. `x` is the middle of the opening. */
export function doorFrame(b: Builder, x: number, y: number, w: number, h: number, m: MaterialName = 'anthracite') {
  for (const s of [-1, 1]) {
    b.box(m, [x + s * (w / 2 + 0.03), y - 0.011, h / 2 + 0.03], [0.06, 0.024, h + 0.06], { round: 0.003 });
    b.trim(() => b.box('rubber', [x + s * (w / 2 - 0.003), y + 0.01, h / 2], [0.006, 0.01, h - 0.01], { bevel: 0.002 }));
  }
  b.box(m, [x, y - 0.011, h + 0.03], [w, 0.024, 0.06], { round: 0.003 });
  b.trim(() => b.box('brushed', [x - w / 2 - 0.0008, y + 0.03, 1.01], [0.002, 0.028, 0.18], { bevel: 0 }));
}

/** Rubber beads that hold the panes between the posts of a glass wall along x. */
export function beads(b: Builder, posts: number[], y: number, h: number, skip: (bay: number) => boolean = () => false) {
  b.trim(() => {
    for (let i = 1; i < posts.length; i++) {
      if (skip(i - 1)) continue;
      const a = posts[i - 1] + 0.025, c = posts[i] - 0.025, x = (a + c) / 2;
      for (const s of [-1, 1]) {
        for (const e of [a + 0.004, c - 0.004]) b.box('rubber', [e, y + s * 0.008, h / 2], [0.008, 0.01, h - 0.18], { bevel: 0.002 });
        for (const z of [0.064, h - 0.124]) b.box('rubber', [x, y + s * 0.008, z], [c - a, 0.01, 0.008], { bevel: 0.002 });
      }
    }
  });
}

/** Two leaves of the entrance in a frame of aluminium; the middle of the doorway is at x = 0, y = 0, the inside towards +y. */
export function entranceLeaves(b: Builder, w: number, h: number) {
  const leaf = w / 2 - 0.006;
  b.box('alu', [0, 0, h + 0.035], [w, 0.084, 0.07], { round: 0.003 });
  for (const s of [-1, 1]) {
    const x = s * (leaf / 2 + 0.004);
    for (const e of [-1, 1]) b.box('brushed', [x + e * (leaf / 2 - 0.026), 0, h / 2 + 0.004], [0.05, 0.044, h - 0.012], { round: 0.003 });
    for (const [z, t] of [[0.1, 0.18], [h - 0.045, 0.076]]) b.box('brushed', [x, 0, z], [leaf - 0.1, 0.044, t], { round: 0.003 });
    b.trim(() => {
      for (const e of [-1, 1]) for (const q of [-1, 1]) b.box('rubber', [x + e * (leaf / 2 - 0.0545), q * 0.012, h / 2 + 0.055], [0.007, 0.012, h - 0.29], { bevel: 0.002 });
      for (const z of [0.3, 1.1, h - 0.25]) b.cyl('steel', [s * (w / 2 - 0.004), 0.026, z], 0.0085, 0.11, { segs: 14 });
      for (const q of [-1, 1]) b.cyl('steel', [x, q * 0.0225, 0.1], 0.004, 0.002, { segs: 10, rot: [turn, 0, 0] });
      // Closers under the head.
      b.box('cabinetGrey', [x + s * 0.12, 0.05, h - 0.05], [0.24, 0.05, 0.056], { round: 0.006 });
      b.box('steel', [x + s * 0.02, 0.075, h - 0.012], [0.26, 0.016, 0.005], { bevel: 0.001, rot: [0, 0, s * 0.1] });
    });
    // Long bows to pull.
    const g = s * 0.075;
    tube(b, 'chrome', [[g, 0.024, 0.78], [g, 0.058, 0.78], [g, 0.069, 0.79], [g, 0.073, 0.81], [g, 0.073, 1.41], [g, 0.069, 1.43], [g, 0.058, 1.44], [g, 0.024, 1.44]], 0.0125, 18);
    b.trim(() => { for (const z of [0.78, 1.44]) b.cyl('chrome', [g, 0.025, z], 0.02, 0.005, { segs: 24, rot: [turn, 0, 0] }); });
  }
  b.box('hole', [0, 0, h / 2], [0.005, 0.03, h - 0.02], { bevel: 0 });
  b.trim(() => { b.cyl('brass', [-0.032, 0.0235, 1.02], 0.0085, 0.005, { segs: 18, rot: [turn, 0, 0] }); b.box('hole', [-0.032, 0.0262, 1.02], [0.0016, 0.0006, 0.009], { bevel: 0 }); });
}
