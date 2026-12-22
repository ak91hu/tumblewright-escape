import type { Builder, V3 } from './builder.ts';
import { rng } from './builder.ts';
import type { MaterialName } from './palette.ts';
import { carton, cushion } from './props.ts';
import { extrude, tube } from './ruin.ts';

/**
 * What the flood has torn from the offices. Every thing is built as it lies on a floor, with its lowest point at z = 0;
 * the table tells how it floats.
 */
export type Float = 'tile' | 'shard' | 'paper' | 'page' | 'sheaf' | 'carton' | 'parcel' | 'bottle' | 'cup' | 'can' | 'binder' | 'folder' | 'plank' | 'foam' | 'crate' | 'bin' | 'sign' | 'cushion' | 'duck' | 'marker';
/** Radius of the footprint, how deep the lowest point hangs under the water, how much it rocks, and the height of the thing. */
export const FLOATS: Record<Float, { radius: number; draft: number; rock: number; h: number }> = {
  tile: { radius: 0.34, draft: 0.013, rock: 0.02, h: 0.02 }, shard: { radius: 0.2, draft: 0.013, rock: 0.04, h: 0.02 }, paper: { radius: 0.16, draft: 0.004, rock: 0.02, h: 0.02 }, page: { radius: 0.15, draft: 0.005, rock: 0.05, h: 0.05 }, sheaf: { radius: 0.18, draft: 0.012, rock: 0.02, h: 0.02 },
  carton: { radius: 0.27, draft: 0.09, rock: 0.09, h: 0.3 }, parcel: { radius: 0.17, draft: 0.07, rock: 0.1, h: 0.17 }, bottle: { radius: 0.11, draft: 0.03, rock: 0.12, h: 0.066 }, cup: { radius: 0.06, draft: 0.03, rock: 0.2, h: 0.09 }, can: { radius: 0.06, draft: 0.03, rock: 0.15, h: 0.066 },
  binder: { radius: 0.2, draft: 0.05, rock: 0.04, h: 0.075 }, folder: { radius: 0.19, draft: 0.01, rock: 0.03, h: 0.02 }, plank: { radius: 0.45, draft: 0.014, rock: 0.03, h: 0.022 }, foam: { radius: 0.17, draft: 0.012, rock: 0.07, h: 0.12 }, crate: { radius: 0.28, draft: 0.06, rock: 0.06, h: 0.24 },
  bin: { radius: 0.18, draft: 0.09, rock: 0.14, h: 0.28 }, sign: { radius: 0.32, draft: 0.022, rock: 0.04, h: 0.05 }, cushion: { radius: 0.25, draft: 0.07, rock: 0.05, h: 0.15 }, duck: { radius: 0.05, draft: 0.022, rock: 0.12, h: 0.09 }, marker: { radius: 0.05, draft: 0.012, rock: 0.05, h: 0.02 },
};

/** A flat piece with the outline `pts` in the plane of the floor. */
const plate = (b: Builder, m: MaterialName, pts: [number, number][], t: number, z = 0) => b.pose([0, 0, z + t / 2], [0, -Math.PI / 2, 0], () => extrude(b, m, pts.map(([x, y]) => [y, -x]), t, 0));

/** Paper that has been wet: a sheet over the surface `z(x, y)`, with lines of print that follow it. */
function leaf(b: Builder, at: V3, yaw: number, [w, h]: [number, number], z: (x: number, y: number) => number, text: number, seed: number, m: MaterialName = 'wetPaper') {
  const r = rng(seed), n = b.detail ? 4 : 8, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * w, y = (j / n - 0.5) * h; pos.push(x, y, z(x, y)); uv.push(x + at[0], y); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = j * (n + 1) + i; idx.push(p, p + 1, p + n + 2, p, p + n + 2, p + n + 1); }
  // The lower side is a sheet of its own, so that both catch the light.
  const under = idx.slice();
  for (let k = 0; k < under.length; k += 3) [under[k], under[k + 1]] = [under[k + 1], under[k]];
  b.mesh(m, pos, uv, idx, at, [0, 0, yaw]);
  b.mesh(m, pos.map((v, i) => (i % 3 === 2 ? v - 0.0006 : v)), uv, under, at, [0, 0, yaw]);
  if (!text) return;
  b.trim(() => {
    const p: number[] = [], t: number[] = [], q: number[] = [];
    const bar = (x: number, y: number, len: number, tall: number) => { const k = 5; for (let i = 0; i < k; i++) { const a = x + (len * i) / k, c = x + (len * (i + 1)) / k, o = p.length / 3; for (const [u, v] of [[a, y], [c, y], [c, y + tall], [a, y + tall]]) { p.push(u, v, z(u, v) + 0.0007); t.push(0, 0); } q.push(o, o + 1, o + 2, o, o + 2, o + 3); } };
    bar(-w * 0.38, h * 0.38, w * 0.45, 0.007);
    for (let i = 0; i < text; i++) if (i % 6 !== 4) bar(-w * 0.38, h * 0.31 - (i * h * 0.68) / text, w * (i % 6 === 3 ? 0.35 : 0.68 + 0.08 * r()), 0.0022);
    b.mesh('anthracite', p, t, q, at, [0, 0, yaw]);
  });
}

/** A carton that burst open on its way: four flaps, a torn strip of tape, the label of a parcel service. */
function openCarton(b: Builder, [w, d, h]: V3) {
  const t = 0.005, m: MaterialName = 'wetCard';
  for (const s of [-1, 1]) { b.box(m, [s * (w / 2 - t / 2), 0, h / 2], [t, d, h], { bevel: 0.0015 }); b.box(m, [0, s * (d / 2 - t / 2), h / 2], [w - 2 * t, t, h], { bevel: 0.0015 }); }
  b.box(m, [0, 0, t / 2], [w - 2 * t, d - 2 * t, t], { bevel: 0 });
  for (const [s, a] of [[-1, 0.5], [1, 0.95]] as const) b.pose([s * (w / 2), 0, h], [0, s * (Math.PI / 2 - a) * 0.9, 0], () => b.box(m, [0, 0, d / 4], [0.004, d * 0.97, d / 2], { bevel: 0.001 }));
  for (const [s, a] of [[-1, 1.15], [1, -0.35]] as const) b.pose([0, s * (d / 2), h], [-s * a, 0, 0], () => b.box(m, [0, 0, d / 4], [w * 0.97, 0.004, d / 2], { bevel: 0.001 }));
  b.box('boxTape', [0, -d / 2 - 0.0008, h * 0.86], [0.05, 0.0014, h * 0.27], { bevel: 0 });
  b.box('wetPaper', [w * 0.18, -d / 2 - 0.0006, h * 0.45], [0.15, 0.0012, 0.1], { bevel: 0 });
  b.trim(() => { for (let k = 0; k < 13; k++) b.box('anthracite', [w * 0.18 - 0.055 + k * 0.0088, -d / 2 - 0.0015, h * 0.43], [k % 3 ? 0.002 : 0.0045, 0.0006, 0.034], { bevel: 0 }); b.box('anthracite', [w * 0.18, -d / 2 - 0.0015, h * 0.45 + 0.034], [0.12, 0.0006, 0.007], { bevel: 0 }); });
}

export function buildDebris(b: Builder, kind: Float) {
  if (kind === 'tile') {
    // A mineral-fibre tile with one corner gone.
    plate(b, 'ceilingTile', [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.12], [0.255, 0.135], [0.235, 0.19], [0.17, 0.205], [0.15, 0.262], [0.115, 0.3], [-0.3, 0.3]], 0.016);
    plate(b, 'ceilingTile', [[-0.288, -0.288], [0.288, -0.288], [0.288, 0.1], [0.23, 0.12], [0.215, 0.175], [0.155, 0.19], [0.13, 0.25], [0.1, 0.288], [-0.288, 0.288]], 0.004, 0.016);
  } else if (kind === 'shard') plate(b, 'ceilingTile', [[-0.2, -0.13], [0.06, -0.16], [0.19, -0.05], [0.15, 0.03], [0.17, 0.09], [0.05, 0.14], [-0.02, 0.1], [-0.13, 0.15], [-0.16, 0.03]], 0.018);
  else if (kind === 'paper') leaf(b, [0, 0, 0.002], 0, [0.21, 0.297], (x, y) => 0.012 * Math.max(0, x / 0.105) ** 3 * (0.5 + y) * 2 + 0.0035 * (1 + Math.sin(y * 24 + x * 9)) * (0.4 + Math.abs(y) * 3), 26, 3);
  else if (kind === 'page') leaf(b, [0, 0, 0.002], 0, [0.21, 0.297], (x, y) => 0.05 * Math.max(0, (x + y * 0.8) / 0.22) ** 2.4 + 0.004 * (1 + Math.sin(y * 31 - x * 17)), 20, 9);
  else if (kind === 'sheaf') for (let k = 0; k < 5; k++) leaf(b, [0.012 * Math.sin(k * 2.3), 0.016 * Math.cos(k * 1.9), 0.001 + k * 0.0022], 0.16 * Math.sin(k * 1.7), [0.21, 0.297], (x, y) => 0.0026 * k * Math.max(0, y / 0.15) ** 2 + 0.0006 * Math.sin(x * 40 + k), k === 4 ? 24 : 0, 12 + k);
  else if (kind === 'carton') openCarton(b, [0.44, 0.33, 0.27]);
  else if (kind === 'parcel') {
    carton(b, [0, 0, 0], [0.28, 0.2, 0.16], 0, 'wetCard');
    b.box('wetPaper', [0.05, -0.1008, 0.075], [0.1, 0.0012, 0.07], { bevel: 0 });
    b.trim(() => { for (let k = 0; k < 9; k++) b.box('anthracite', [0.015 + k * 0.0085, -0.1016, 0.062], [k % 3 ? 0.002 : 0.004, 0.0006, 0.024], { bevel: 0 }); b.box('anthracite', [0.05, -0.1016, 0.096], [0.076, 0.0006, 0.006], { bevel: 0 }); });
  } else if (kind === 'cup') {
    // A paper cup with its lid and a sleeve of corrugated board, on its side.
    b.pose([0, -0.05, 0.036], [-Math.PI / 2 + 0.085, 0, 0], () => {
      b.lathe('wetPaper', [0, 0, 0], [[0, 0.004], [0.027, 0.004], [0.0275, 0], [0.029, 0.001], [0.0405, 0.104], [0.042, 0.106]], 28);
      b.lathe('wetCard', [0, 0, 0], [[0.0325, 0.03], [0.0331, 0.03], [0.0385, 0.078], [0.0378, 0.078]], 28);
      b.lathe('plasticWhite', [0, 0, 0], [[0.0425, 0.101], [0.0438, 0.103], [0.0438, 0.109], [0.041, 0.112], [0.0385, 0.12], [0.036, 0.1215], [0.034, 0.117], [0, 0.116]], 28);
    });
  } else if (kind === 'can') {
    b.pose([0, -0.06, 0.033], [-Math.PI / 2, 0, 0], () => {
      b.lathe('steel', [0, 0, 0], [[0, 0.007], [0.021, 0.006], [0.024, 0], [0.027, 0.003], [0.033, 0.012], [0.033, 0.014]], 26);
      b.lathe('enamelGreen', [0, 0, 0], [[0.033, 0.014], [0.033, 0.045], [0.0322, 0.052], [0.0328, 0.06], [0.033, 0.066], [0.033, 0.102], [0.0325, 0.105]], 26);
      b.lathe('steel', [0, 0, 0], [[0.0325, 0.105], [0.0275, 0.115], [0.0275, 0.119], [0.0262, 0.1195], [0.0255, 0.116], [0, 0.116]], 26);
      b.trim(() => b.box('steel', [0, 0.006, 0.1172], [0.013, 0.021, 0.0012], { bevel: 0.0004 }));
    });
  } else if (kind === 'binder') {
    // Lies on its side: covers, the block of paper between them, the rings that hold it.
    b.box('drumRed', [0, 0, 0.0018], [0.285, 0.318, 0.0036], { bevel: 0.001 });
    b.box('drumRed', [0.004, 0, 0.07], [0.285, 0.318, 0.0036], { bevel: 0.001, rot: [0, -0.03, 0] });
    b.box('drumRed', [-0.142, 0, 0.034], [0.0036, 0.318, 0.066], { bevel: 0.001 });
    for (const [k, h] of [[0, 0.018], [1, 0.02], [2, 0.012]] as const) b.box('wetPaper', [0.008 + k * 0.006, 0.004 - k * 0.005, 0.0045 + [0, 0.0185, 0.039][k] + h / 2], [0.21, 0.297, h], { bevel: 0.002, rot: [0, 0, 0.012 * (k - 1)] });
    b.trim(() => {
      b.box('wetPaper', [-0.1442, 0.03, 0.034], [0.0008, 0.19, 0.052], { bevel: 0 });
      for (const s of [-0.04, 0.04]) tube(b, 'chrome', [[-0.125, s, 0.006], [-0.118, s, 0.04], [-0.1, s, 0.062], [-0.082, s, 0.056], [-0.078, s, 0.006]], 0.002, 6);
      b.cyl('chrome', [-0.1445, -0.1, 0.034], 0.012, 0.001, { segs: 16, rot: [0, Math.PI / 2, 0], open: true });
    });
  } else if (kind === 'folder') {
    plate(b, 'noteYellow', [[-0.12, -0.157], [0.12, -0.157], [0.12, 0.157], [-0.12, 0.157]], 0.0009);
    leaf(b, [0.008, 0.006, 0.0016], 0.05, [0.21, 0.297], (x, y) => 0.001 + 0.0008 * Math.sin(y * 20), 0, 5);
    leaf(b, [0.004, 0, 0.004], 0, [0.236, 0.31], (x) => 0.0008 + 0.016 * Math.max(0, x / 0.118) ** 2, 0, 6, 'noteYellow');
    plate(b, 'noteYellow', [[-0.135, 0.02], [-0.12, 0.012], [-0.12, 0.108], [-0.135, 0.1]], 0.0009);
  } else if (kind === 'plank') {
    // A shelf board with its edge band and the holes of the pins.
    b.box('oak', [0, 0, 0.011], [0.24, 0.78, 0.02], { bevel: 0.0015 });
    b.trim(() => { for (const x of [-0.08, 0.08]) for (const y of [-0.36, 0.36]) b.cyl('steel', [x, y, 0.0212], 0.006, 0.001, { segs: 12 }); });
  } else if (kind === 'foam') {
    // The corner piece that held a screen in its carton.
    extrude(b, 'plasticWhite', [[-0.13, 0], [0.13, 0], [0.13, 0.12], [0.075, 0.12], [0.06, 0.055], [-0.02, 0.05], [-0.035, 0.085], [-0.13, 0.085]], 0.15, 0.006, [0, 0, 0.006]);
    b.trim(() => { for (const y of [-0.085, 0.1]) b.cyl('hole', [0.0752, y, 0.045], 0.017, 0.0008, { segs: 14, rot: [0, Math.PI / 2, 0] }); });
  } else if (kind === 'crate') {
    // The blue tray of the mail room: ribs outside, a folded rim, open grips at the ends.
    const w = 0.42, d = 0.31, h = 0.21, m: MaterialName = 'capBlue';
    b.box(m, [0, 0, 0.006], [w - 0.03, d - 0.03, 0.01], { bevel: 0.002 });
    for (const s of [-1, 1]) {
      b.box(m, [0, s * (d / 2 - 0.01), h / 2], [w - 0.014, 0.004, h], { bevel: 0.001, rot: [-s * 0.045, 0, 0] });
      for (const z of [0.05, h - 0.022]) b.box(m, [s * (w / 2 - 0.01), 0, z], [0.004, d - 0.014, z < 0.1 ? 0.1 : 0.044], { bevel: 0.001, rot: [0, s * 0.045, 0] });
      for (const y of [-1, 1]) b.box(m, [s * (w / 2 - 0.01), y * 0.1, 0.13], [0.004, d / 2 - 0.055, 0.075], { bevel: 0.001, rot: [0, s * 0.045, 0] });
      b.box(m, [0, s * (d / 2 + 0.004), h], [w + 0.028, 0.016, 0.012], { bevel: 0.003 });
      b.box(m, [s * (w / 2 + 0.006), 0, h], [0.016, d + 0.01, 0.012], { bevel: 0.003 });
    }
    b.trim(() => { for (const s of [-1, 1]) for (let k = 0; k < 7; k++) b.box(m, [(k - 3) * 0.058, s * (d / 2 - 0.004), h / 2], [0.004, 0.012, h - 0.02], { bevel: 0.001, rot: [-s * 0.045, 0, 0] }); });
    b.box('wetPaper', [0, -d / 2 - 0.0005, 0.115], [0.1, 0.0012, 0.06], { bevel: 0, rot: [0.045, 0, 0] });
  } else if (kind === 'bin') {
    b.pose([0, -0.15, 0.131], [-Math.PI / 2 + 0.117, 0, 0], () => {
      b.lathe('anthracite', [0, 0, 0], [[0, 0.004], [0.1, 0.004], [0.103, 0], [0.105, 0.004], [0.138, 0.29], [0.143, 0.294], [0.142, 0.3], [0.136, 0.299], [0.133, 0.29], [0.1, 0.012], [0, 0.01]], 36);
      b.trim(() => { for (const z of [0.05, 0.24]) b.lathe('anthracite', [0, 0, 0], [[0.105 + z * 0.115, z - 0.004], [0.108 + z * 0.115, z], [0.105 + z * 0.115, z + 0.004]], 36); });
    });
    b.in([0.02, 0.05, 0.03], 0.3, () => b.sphere('wetPaper', [0, 0, 0], 0.03, [1, 0.8, 0.7], 8));
  } else if (kind === 'sign') {
    // The yellow board that warns of wet floors, folded shut.
    for (const [z, tilt] of [[0.0045, 0], [0.0265, 0.035]] as const) b.pose([0, 0, z], [tilt, 0, 0], () => {
      plate(b, 'guardYellow', [[-0.145, -0.3], [-0.095, -0.3], [-0.08, -0.265], [0.08, -0.265], [0.095, -0.3], [0.145, -0.3], [0.09, 0.29], [0.06, 0.31], [-0.06, 0.31], [-0.09, 0.29]], 0.009, -0.0045);
      b.trim(() => b.box('hole', [0, 0.27, 0.0049], [0.085, 0.022, 0.0006], { bevel: 0 }));
    });
    b.trim(() => {
      const z = 0.0405;
      b.pose([0, 0, z - 0.0415], [0.035, 0, 0], () => {
        const tri = (s: number, y: number, h: number, m: MaterialName) => b.mesh(m, [-s, y - s * 0.75, h, s, y - s * 0.75, h, 0, y + s, h], [0, 0, 1, 0, 0, 1], [0, 1, 2]);
        tri(0.082, 0.06, 0.034, 'anthracite'); tri(0.062, 0.058, 0.0343, 'guardYellow');
        b.box('anthracite', [0, 0.062, 0.0346], [0.011, 0.045, 0.0004], { bevel: 0 }); b.box('anthracite', [0, 0.026, 0.0346], [0.011, 0.011, 0.0004], { bevel: 0 });
        for (const [y, w] of [[-0.08, 0.15], [-0.115, 0.11], [-0.17, 0.17]] as const) b.box('anthracite', [0, y, 0.0342], [w, 0.016, 0.0004], { bevel: 0 });
      });
    });
    for (const s of [-1, 1]) b.cyl('guardYellow', [s * 0.05, 0.312, 0.0155], 0.011, 0.045, { segs: 12, rot: [0, Math.PI / 2, 0] });
  } else if (kind === 'cushion') {
    cushion(b, 'felt', [0, 0, 0.072], [0.44, 0.44, 0.145], (x, y) => 0.008 * Math.sin(x * 4 + 1) * Math.cos(y * 3));
    b.trim(() => tube(b, 'felt', Array.from({ length: 41 }, (_, i): V3 => { const a = (i / 40) * Math.PI * 2, u = Math.cos(a), v = Math.sin(a), k = 1 / (Math.abs(u) ** 5 + Math.abs(v) ** 5) ** 0.2; return [u * k * 0.222, v * k * 0.222, 0.072 + 0.008 * Math.sin(u * k * 4 + 1) * Math.cos(v * k * 3)]; }), 0.0045, 6));
  } else if (kind === 'duck') {
    // Somebody explained their bugs to it.
    b.sphere('noteYellow', [0, 0, 0.03], 0.036, [0.85, 1.15, 0.8], 22);
    b.sphere('noteYellow', [0, 0.022, 0.068], 0.022, [1, 1, 0.97], 20);
    b.sphere('noteYellow', [0, -0.04, 0.045], 0.014, [0.7, 1.1, 0.7], 12);
    b.sphere('coral', [0, 0.045, 0.063], 0.009, [1.05, 1.1, 0.4], 12);
    b.trim(() => { for (const s of [-1, 1]) { b.sphere('plastic', [s * 0.0105, 0.0385, 0.075], 0.0032, [1, 0.6, 1.2], 8); b.sphere('noteYellow', [s * 0.029, -0.004, 0.035], 0.018, [0.35, 1.15, 0.7], 12); } });
  } else if (kind === 'marker') {
    b.cyl('plasticWhite', [0, -0.012, 0.009], 0.0085, 0.088, { segs: 16, rot: [Math.PI / 2, 0, 0] });
    b.cyl('capBlue', [0, 0.05, 0.009], 0.009, 0.042, { segs: 16, rot: [Math.PI / 2, 0, 0], r2: 0.0085 });
    b.cyl('capBlue', [0, -0.059, 0.009], 0.0087, 0.008, { segs: 16, rot: [Math.PI / 2, 0, 0] });
  } else {
    // A drinks bottle with a foot, grooves for the grip, a label, and a rest of water in it.
    b.pose([0, 0, 0.0335], [-Math.PI / 2, 0, 0], () => {
      b.lathe('bottlePlastic', [0, 0, 0], [[0, -0.1], [0.012, -0.103], [0.022, -0.11], [0.029, -0.108], [0.033, -0.1], [0.033, -0.066], [0.0305, -0.061], [0.033, -0.056], [0.033, -0.046], [0.0305, -0.041], [0.033, -0.036], [0.033, 0.036], [0.0318, 0.052], [0.026, 0.074], [0.017, 0.092], [0.0125, 0.1], [0.0125, 0.107], [0.016, 0.108], [0.016, 0.11], [0.0125, 0.111]], 30);
      b.cyl('enamelBlue', [0, 0, 0.002], 0.0334, 0.06, { segs: 30, open: true });
      b.cyl('capBlue', [0, 0, 0.119], 0.0148, 0.017, { segs: 18 });
      b.trim(() => { for (let k = 0; k < 18; k++) b.box('capBlue', [0.0148 * Math.cos(k * 0.349), 0.0148 * Math.sin(k * 0.349), 0.119], [0.0014, 0.0014, 0.015], { bevel: 0 }); });
    });
  }
}
