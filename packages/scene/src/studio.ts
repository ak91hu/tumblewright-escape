import type { Builder, V3 } from './builder.ts';
import { BELOW, CONSOLE_BELOW, lockBelow, shellBelow, stool, STUDIO, volumeBelow } from './below.ts';
import { cable, vent } from './fittings.ts';
import type { MaterialName } from './palette.ts';
import { plant } from './props.ts';
import { sag, tube } from './ruin.ts';
import { consoleDesk, lamp } from './sorting.ts';

/** Room 6: the print studio. Heights in this file count from its floor, see STUDIO.z. */
export const STUDIO_VOLUME = volumeBelow(STUDIO.z);
/** Large-format printer along the west wall. The sheet slides out of the slot at `x`, `z` and down a cloth at 45 degrees. */
export const PRINTER = { x: 0.02, y: -7.75, z: 1.02, w: 1.72, depth: 0.62, /** Where the head travels. */ head: { x: -0.2, z: 1.225, half: 0.56 } };
export const SHEET = { w: 0.8, h: 1.2 };
export const POSTERS = { x: [1.5, 2.65, 3.8], z: 1.56, w: 0.8, h: 1.2 };

const { x0: X0, y0: Y0, y1: Y1, h: H } = BELOW;
const INKS = ['inkCyan', 'inkMagenta', 'inkYellow', 'plastic', 'enamelGreen', 'coral'] as const;

export const buildStudio = (b: Builder) => b.in([0, 0, STUDIO.z], 0, () => {
  shellBelow(b, 'paleFloor', ['coral', 'brickWhite', 'brickWhite'], 'plasticWhite');
  roof(b);
  lockBelow(b, 'studioLock', 'plasticWhite');
  posters(b);
  printer(b);
  b.item('console', () => consoleDesk(b, CONSOLE_BELOW.studio, { id: 'studioConsole', anchor: 'console', paint: 'plasticWhite', cup: 'inkYellow' }));
  cuttingTable(b);
  stool(b, 4.05, -9.98, 'guardYellow', 'plasticWhite', 0.3);
  stool(b, 5.4, -10.02, 'inkCyan', 'plasticWhite', 0.8);
  inkShelves(b);
  rolls(b);
  pinRail(b);
  dryingLine(b);
  plant(b, 6.72, -6.25, 0, { h: 1.3, s: 1.2, n: 18 });
  b.anchor('robot', [5.35, -7, 0]);
});

/** White slab with pipes, lamps over the work and spots on the frames. */
function roof(b: Builder) {
  b.plane('wall', [3.2, -8.9, H], [8.06, 6.26], true);
  for (const x of [0.6, 3.1, 5.6]) for (const y of [-10.8, -8.6]) {
    lamp(b, x, y, 1.5, 0, H);
    // The lamps shine at the ceiling too. The strips lie beside them and low enough for the topmost probes to see them.
    if (b.baking) for (const s of [-1, 1]) b.plane('bakeSpot', [x, y + s * 0.15, H - 0.34], [1.4, 0.06]);
  }
  const along = (m: MaterialName, y: number, z: number, r: number) => {
    b.cyl(m, [3.2, y, z], r, 7.98, { segs: 24, rot: [0, Math.PI / 2, 0] });
    b.trim(() => { for (let k = 0; k < 6; k++) { const x = -0.2 + k * 1.35; b.cyl('alu', [x, y, z], r + 0.004, 0.022, { segs: 24, rot: [0, Math.PI / 2, 0] }); b.cyl('alu', [x, y, (z + H) / 2], 0.004, H - z, { segs: 8 }); } });
  };
  along('inkCyan', -11.62, H - 0.16, 0.055);
  along('guardYellow', -11.46, H - 0.13, 0.03);
  b.box('plasticWhite', [POSTERS.x[1], Y1 - 1.05, H - 0.05], [3.9, 0.036, 0.034], { bevel: 0.004 });
  for (const x of POSTERS.x) b.in([x, Y1 - 1.05, H - 0.12], 0, () => {
    b.cyl('plasticWhite', [0, 0, 0.03], 0.008, 0.06, { segs: 12 });
    b.pose([0, 0, -0.02], [0.62, 0, 0], () => { b.cyl('plasticWhite', [0, 0, 0], 0.045, 0.15, { segs: 28 }); b.cyl('downlight', [0, 0, -0.0755], 0.036, 0.002, { segs: 28 }); });
    if (b.baking) b.pose([0, 0.05, -0.12], [0.62, 0, 0], () => b.plane('bakeSpot', [0, 0, 0], [0.24, 0.24], true));
  });
}

/** Three frames of oak with white paper in them, waiting for a picture. */
function posters(b: Builder) {
  const { z, w, h } = POSTERS, t = 0.032;
  POSTERS.x.forEach((x, k) => {
    for (const s of [-1, 1]) { b.box('oak', [x + s * (w / 2 + t / 2), Y1 - 0.02, z], [t, 0.036, h + 2 * t], { bevel: 0.004 }); b.box('oak', [x, Y1 - 0.02, z + s * (h / 2 + t / 2)], [w + 0.002, 0.036, t], { bevel: 0.004 }); }
    b.box('plasticWhite', [x, Y1 - 0.009, z], [w, 0.01, h], { bevel: 0 });
    b.label(`poster${k + 1}`, [x, Y1 - 0.0155, z], [w, h]);
    // A coloured dot on the wall under each frame.
    b.cyl(INKS[k], [x, Y1 - 0.006, z - h / 2 - 0.16], 0.045, 0.012, { segs: 32, rot: [Math.PI / 2, 0, 0] });
  });
  b.anchor('posters', [POSTERS.x[1], Y1 - 0.02, z]);
}

/** In the frame of the printer the front looks to -y; its slot lies at the origin. */
function printer(b: Builder) {
  const { w, depth: d, z: slot } = PRINTER, back = d + 0.04, mid = back - d / 2;
  b.in([PRINTER.x, PRINTER.y, 0], Math.PI / 2, () => {
    b.item('printer', () => {
      for (const s of [-1, 1]) {
        b.box('anthracite', [s * (w / 2 - 0.16), mid, 0.075], [0.07, d + 0.08, 0.05], { bevel: 0.01 });
        b.box('anthracite', [s * (w / 2 - 0.16), mid, 0.42], [0.08, 0.16, 0.68], { bevel: 0.01 });
        b.trim(() => { for (const e of [-1, 1]) { b.cyl('rubber', [s * (w / 2 - 0.16), mid + e * (d / 2 - 0.01), 0.027], 0.026, 0.024, { segs: 20, rot: [0, Math.PI / 2, 0] }); } });
      }
      b.box('anthracite', [0, mid, 0.3], [w - 0.4, 0.06, 0.05], { bevel: 0.006 });
      // Body: a white trough, rounded cheeks in a bright colour, and a long window over the head.
      b.box('shell', [0, mid + 0.02, 0.88], [w - 0.3, d - 0.05, 0.24], { round: 0.02 });
      b.box('shell', [0, back - 0.13, 1.17], [w - 0.3, 0.25, 0.36], { round: 0.02 });
      b.box('shell', [0, 0.055, 1.3], [w - 0.3, 0.1, 0.1], { round: 0.018 });
      b.box('anthracite', [0, 0.18, 1.006], [w - 0.32, 0.32, 0.012], { bevel: 0 });
      b.box('hole', [0, 0.02, 1.1], [w - 0.32, 0.004, 0.17], { bevel: 0 });
      b.box('coral', [0, 0.0195, 1.225], [w - 0.32, 0.012, 0.028], { bevel: 0.003 });
      b.box('glass', [0, 0.24, 1.335], [w - 0.32, 0.29, 0.006], { bevel: 0 });
      b.cyl('chrome', [0, 0.17, 1.155], 0.012, w - 0.31, { segs: 18, rot: [0, Math.PI / 2, 0] });
      b.box('rubber', [0, 0.24, 1.17], [w - 0.32, 0.004, 0.012], { bevel: 0 });
      for (const s of [-1, 1]) {
        b.box('coral', [s * (w / 2 - 0.08), mid - 0.01, 1.06], [0.16, d + 0.03, 0.62], { round: 0.035 });
        b.trim(() => b.in([s * (w / 2 + 0.0005), mid, 1.0], (s * Math.PI) / 2, () => vent(b, 'coral', [0, 0, -0.1], 0.3, 6)));
      }
      // Ink tanks behind a flap, and the panel with its small screen.
      INKS.slice(0, 4).forEach((m, k) => { b.box('plastic', [-w / 2 + 0.075, -0.0185 + mid - d / 2, 0.86 + k * 0.062], [0.1, 0.02, 0.05], { bevel: 0.004 }); b.box(m === 'plastic' ? 'anthracite' : m, [-w / 2 + 0.075, -0.031 + mid - d / 2, 0.86 + k * 0.062], [0.07, 0.008, 0.032], { bevel: 0.003 }); });
      b.box('plastic', [w / 2 - 0.08, mid - d / 2 - 0.014, 1.2], [0.13, 0.024, 0.2], { bevel: 0.006 });
      b.box('screenOff', [w / 2 - 0.08, mid - d / 2 - 0.0268, 1.228], [0.108, 0.002, 0.11], { bevel: 0 });
      b.trim(() => { for (let k = 0; k < 3; k++) b.cyl(['enamelGreen', 'plasticWhite', 'drumRed'][k] as MaterialName, [w / 2 - 0.118 + k * 0.038, mid - d / 2 - 0.028, 1.135], 0.011, 0.007, { segs: 18, rot: [Math.PI / 2, 0, 0] }); });
      // Roll of paper behind the body.
      b.cyl('paper', [0, mid + 0.06, 0.62], 0.085, w - 0.5, { segs: 36, rot: [0, Math.PI / 2, 0] });
      b.cyl('cardboard', [0, mid + 0.06, 0.62], 0.03, w - 0.46, { segs: 24, rot: [0, Math.PI / 2, 0] });
      for (const s of [-1, 1]) b.cyl('anthracite', [s * (w / 2 - 0.225), mid + 0.06, 0.62], 0.05, 0.03, { segs: 28, rot: [0, Math.PI / 2, 0] });
      // Signal lamps on a mast.
      b.cyl('alu', [w / 2 - 0.08, back - 0.1, 1.44], 0.011, 0.16, { segs: 14 });
      b.cyl('anthracite', [w / 2 - 0.08, back - 0.1, 1.525], 0.037, 0.02, { segs: 28 });
      b.solid([0, mid, 0.68], [w, d + 0.04, 1.36]);
    });
    // The cloth that catches the sheet, between two rods.
    const run = SHEET.h * Math.SQRT1_2, top = slot - 0.022, low = slot - run - 0.05;
    b.item('cloth', () => {
      // Two sides, a little apart, so that each has its own light.
      const n = 10;
      for (const side of [0, 1]) {
        const pos: number[] = [], uv: number[] = [], idx: number[] = [];
        for (let i = 0; i <= n; i++) {
          const t = i / n, y = 0.012 - (run + 0.05) * t, z = top + (low - top) * t - 0.014 * Math.sin(Math.PI * t) - side * 0.002, q = i * 2;
          for (const s of [-1, 1]) { pos.push(s * (SHEET.w / 2 + 0.07), y, z); uv.push(s * 0.47, t * 1.2); }
          if (i) idx.push(...(side ? [q - 2, q + 1, q, q - 2, q - 1, q + 1] : [q - 2, q, q + 1, q - 2, q + 1, q - 1]));
        }
        b.mesh('fabricBlue', pos, uv, idx);
      }
      b.cyl('alu', [0, 0.012 - run - 0.05, low], 0.011, SHEET.w + 0.2, { segs: 16, rot: [0, Math.PI / 2, 0] });
      for (const s of [-1, 1]) {
        // A bent tube: from the lower rod down to the floor, back under the machine and up to its foot.
        const e = s * (SHEET.w / 2 + 0.1), y0 = 0.012 - run - 0.05;
        tube(b, 'alu', [[e, y0, low + 0.01], [e, y0, 0.05], [e, y0 + 0.012, 0.025], [e, y0 + 0.04, 0.0135], [e, 0.1, 0.0135], [e, 0.13, 0.025], [e, 0.142, 0.05], [e, 0.142, 0.75]], 0.012, b.segs(14, 6));
        b.box('alu', [s * (SHEET.w / 2 + 0.1), 0.0, 0.9], [0.02, 0.05, 0.09], { bevel: 0.003 });
      }
    });
    b.solid([0, -0.42, 0.4], [SHEET.w + 0.22, 0.86, 0.8]);
    b.pose([0, -run / 2 - 0.004, slot - run / 2], [-Math.PI / 4, 0, 0], () => b.label('studioSheet', [0, 0, 0], [SHEET.w, SHEET.h]));
    b.anchor('printer', [0, -0.05, 1.05]);
    b.anchor('signal', [w / 2 - 0.08, back - 0.1, 1.565]);
  });
  cable(b, sag([-0.7, PRINTER.y - 0.7, 0.55], [X0 + 0.02, PRINTER.y - 1.05, 0.32], 0.12, 5), 0.006);
  b.box('plasticWhite', [X0 + 0.008, PRINTER.y - 1.05, 0.32], [0.016, 0.16, 0.085], { bevel: 0.003 });
}

function cuttingTable(b: Builder) {
  const x = 4.75, y = -8.95, w = 2.1, d = 1.1, h = 0.9;
  b.item('table', () => {
    b.box('laminate', [x, y, h - 0.018], [w, d, 0.036], { bevel: 0.005 });
    b.box('oak', [x, y, h - 0.045], [w - 0.02, d - 0.02, 0.018], { bevel: 0.002 });
    for (const s of [-1, 1]) for (const e of [-1, 1]) b.box('guardYellow', [x + s * (w / 2 - 0.09), y + e * (d / 2 - 0.09), (h - 0.054) / 2], [0.06, 0.06, h - 0.054], { bevel: 0.006 });
    for (const s of [-1, 1]) { b.box('guardYellow', [x, y + s * (d / 2 - 0.09), h - 0.09], [w - 0.24, 0.035, 0.07], { bevel: 0.004 }); b.box('guardYellow', [x + s * (w / 2 - 0.09), y, h - 0.09], [0.035, d - 0.24, 0.07], { bevel: 0.004 }); }
    b.box('oak', [x, y, 0.24], [w - 0.14, d - 0.14, 0.025], { bevel: 0.003 });
    b.solid([x, y, h / 2], [w, d, h]);
  });
  // Rolls of paper on the lower shelf.
  for (const [k, m] of (['paper', 'inkMagenta', 'paper', 'inkYellow', 'paper'] as const).entries()) {
    const ry = y - 0.36 + k * 0.17, r = 0.055 + (k % 3) * 0.011, l = 1.25 + (k % 2) * 0.2;
    b.cyl(m, [x + (k % 2) * 0.05, ry, 0.2525 + r], r, l, { segs: 28, rot: [0, Math.PI / 2, 0] });
    for (const s of [-1, 1]) b.cyl('hole', [x + (k % 2) * 0.05 + s * (l / 2 + 0.0004), ry, 0.2525 + r], r * 0.45, 0.0008, { segs: 20, rot: [0, Math.PI / 2, 0] });
  }
  // Mat with a grid, on which nothing is written.
  b.box('matTeal', [x + 0.12, y - 0.05, h + 0.002], [1.5, 0.86, 0.004], { bevel: 0.0012 });
  b.trim(() => b.pose([x + 0.12, y - 0.05, h + 0.0043], [-Math.PI / 2, 0, 0], () => {
    // Thin lines every five centimetres, thicker ones every quarter of a metre.
    const lines: [number, number, number, number][] = [];
    for (let i = -14; i <= 14; i++) { const t = i % 5 ? 0.0008 : 0.0018; lines.push([i * 0.05 - t / 2, -0.4, t, 0.8]); }
    for (let i = -8; i <= 8; i++) { const t = i % 5 ? 0.0008 : 0.0018; lines.push([-0.72, i * 0.05 - t / 2, 1.44, t]); }
    grid(b, lines.filter(([, , u, v]) => v > u), 0);
    grid(b, lines.filter(([, , u, v]) => u > v), -0.0002);
  }));
  // A cut sheet, a steel rule, a knife, a brayer and a jar of pencils.
  b.box('paper', [x + 0.28, y + 0.02, h + 0.0052], [0.46, 0.34, 0.0012], { bevel: 0, rot: [0, 0, 0.12] });
  for (const [k, m] of (['inkCyan', 'coral', 'inkYellow'] as const).entries()) b.box(m, [x + 0.19 + k * 0.1, y + 0.03 + (k % 2) * 0.05, h + 0.0062 + k * 0.0006], [0.13, 0.13, 0.0008], { bevel: 0, rot: [0, 0, 0.12 + k * 0.3] });
  b.box('brushed', [x + 0.02, y - 0.24, h + 0.0062], [0.62, 0.034, 0.0026], { bevel: 0.0006, rot: [0, 0, 0.05] });
  b.trim(() => b.in([x + 0.02, y - 0.24, h + 0.0077], 0.05, () => b.pose([0, 0, 0], [-Math.PI / 2, 0, 0], () => grid(b, Array.from({ length: 59 }, (_, i): [number, number, number, number] => [-0.29 + i * 0.01, 0.016 - (i % 5 ? 0.006 : 0.011), 0.0008, i % 5 ? 0.006 : 0.011]), 0))));
  b.box('inkYellow', [x + 0.55, y - 0.27, h + 0.013], [0.15, 0.022, 0.017], { round: 0.006, rot: [0, 0, 0.5] });
  b.box('steel', [x + 0.47, y - 0.313, h + 0.013], [0.045, 0.012, 0.001], { bevel: 0, rot: [0, 0, 0.5] });
  b.cyl('rubber', [x - 0.42, y + 0.2, h + 0.0285], 0.024, 0.16, { segs: 28, rot: [Math.PI / 2, 0, 0.3] });
  tube(b, 'chrome', [[x - 0.395, y + 0.286, h + 0.0285], [x - 0.445, y + 0.27, h + 0.04], [x - 0.49, y + 0.23, h + 0.046], [x - 0.53, y + 0.166, h + 0.05]], 0.0035, b.segs(10, 6));
  b.cyl('oak', [x - 0.585, y + 0.149, h + 0.0505], 0.013, 0.11, { segs: 20, rot: [0, Math.PI / 2, 0.3] });
  b.item('jar', () => {
    const jx = x - 0.86, jy = y + 0.36;
    b.lathe('inkCyan', [jx, jy, h + 0.0005], [[0, 0.004], [0.04, 0], [0.045, 0.006], [0.045, 0.1], [0.042, 0.102], [0.0405, 0.098], [0.0405, 0.01], [0, 0.01]], 36);
    for (let k = 0; k < 7; k++) { const a = k * 0.9, m = (['coral', 'inkYellow', 'oak', 'enamelGreen', 'inkMagenta', 'plasticWhite', 'enamelBlue'] as const)[k]; b.cyl(m, [jx + 0.021 * Math.cos(a), jy + 0.021 * Math.sin(a), h + 0.1], 0.0036, 0.17 + (k % 3) * 0.012, { segs: 6, rot: [-0.13 * Math.sin(a), 0.13 * Math.cos(a), 0] }); }
  });
  for (let k = 0; k < 5; k++) b.box(k % 2 ? 'boxWhite' : 'paper', [x - 0.84 + b.uniform(-0.004, 0.004), y - 0.18, h + 0.003 + k * 0.0052], [0.3, 0.42, 0.005], { bevel: 0.0008, rot: [0, 0, b.uniform(-0.04, 0.04)] });
}
/** Flat rectangles [x, z, w, h] on the plane at `y`, white. */
function grid(b: Builder, rects: [number, number, number, number][], y: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  rects.forEach(([x, z, w, h], i) => { pos.push(x, y, z, x + w, y, z, x + w, y, z + h, x, y, z + h); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  b.mesh('plasticWhite', pos, uv, idx);
}

/** Bottles and tins of ink on two boards of oak. */
function inkShelves(b: Builder) {
  const x = 3.35, w = 2.3;
  for (const z of [1.12, 1.52, 1.92]) {
    b.box('oak', [x, Y0 + 0.12, z], [w, 0.22, 0.026], { bevel: 0.004 });
    for (const s of [-1, 0, 1]) { b.box('plasticWhite', [x + s * (w / 2 - 0.12), Y0 + 0.1, z - 0.019], [0.03, 0.19, 0.01], { bevel: 0.002 }); b.box('plasticWhite', [x + s * (w / 2 - 0.12), Y0 + 0.008, z - 0.075], [0.03, 0.012, 0.12], { bevel: 0.002 }); }
    let at = x - w / 2 + 0.09, k = Math.round(z * 10);
    while (at < x + w / 2 - 0.08) {
      const m = INKS[(k * 5 + 1) % 6], kind = b.random(), top = z + 0.0132, y = Y0 + 0.125 + b.uniform(-0.02, 0.02);
      k++;
      if (kind < 0.5) {
        // Bottle with a cap and a paper band.
        const r = b.uniform(0.032, 0.04), h = b.uniform(0.13, 0.18);
        b.lathe(m, [at, y, top], [[0, 0.002], [r - 0.003, 0], [r, 0.005], [r, h * 0.72], [r * 0.8, h * 0.84], [0.0145, h * 0.92], [0.0145, h]], 32);
        b.cyl('plasticWhite', [at, y, top + h + 0.008], 0.018, 0.03, { segs: 24 });
        b.cyl('paper', [at, y, top + h * 0.38], r + 0.0006, h * 0.34, { segs: 32 });
        at += r * 2 + b.uniform(0.02, 0.05);
      } else if (kind < 0.85) {
        const r = b.uniform(0.048, 0.06), h = b.uniform(0.08, 0.13);
        b.cyl('alu', [at + 0.015, y, top + h / 2], r - 0.002, h, { segs: 36 });
        b.cyl(m, [at + 0.015, y, top + h * 0.5], r, h * 0.7, { segs: 36 });
        b.lathe('alu', [at + 0.015, y, top + h], [[r, -0.004], [r + 0.001, 0.001], [r - 0.004, 0.004], [r - 0.008, 0.001], [0, 0.001]], 36);
        at += r * 2 + b.uniform(0.02, 0.05);
      } else at += 0.12;
    }
  }
}

/** Long rolls that stand in an open crate. */
function rolls(b: Builder) {
  const x = 5.55, y = Y0 + 0.31, w = 0.9, d = 0.44;
  b.item('crate', () => {
    b.box('oak', [x, y, 0.045], [w, d, 0.03], { bevel: 0.003 });
    for (const s of [-1, 1]) for (const e of [-1, 1]) { b.box('oak', [x + s * (w / 2 - 0.02), y + e * (d / 2 - 0.02), 0.3], [0.04, 0.04, 0.6], { bevel: 0.004 }); b.cyl('rubber', [x + s * (w / 2 - 0.05), y + e * (d / 2 - 0.05), 0.015], 0.03, 0.03, { segs: 16 }); }
    for (const z of [0.16, 0.36, 0.55]) { for (const e of [-1, 1]) b.box('oak', [x, y + e * (d / 2 - 0.006), z], [w - 0.06, 0.012, 0.08], { bevel: 0.002 }); for (const s of [-1, 1]) b.box('oak', [x + s * (w / 2 - 0.006), y, z], [0.012, d - 0.06, 0.08], { bevel: 0.002 }); }
    b.solid([x, y, 0.5], [w, d, 1]);
  });
  const looks = ['paper', 'inkCyan', 'paper', 'coral', 'boxWhite', 'inkYellow', 'paper', 'inkMagenta', 'paper', 'enamelGreen'] as const;
  looks.forEach((m, k) => {
    const rx = x - 0.32 + (k % 5) * 0.16, ry = y - 0.1 + Math.floor(k / 5) * 0.2, r = 0.045 + (k % 3) * 0.007, h = 0.95 + ((k * 7) % 5) * 0.09;
    b.cyl(m, [rx, ry, 0.062 + h / 2], r, h, { segs: 26 });
    b.cyl('cardboard', [rx, ry, 0.062 + h + 0.0004], r * 0.6, 0.0008, { segs: 22 });
    b.cyl('hole', [rx, ry, 0.062 + h + 0.001], r * 0.48, 0.0008, { segs: 22 });
  });
}

/** Rail on the brick with cards pinned to it: patches of colour, no words. */
function pinRail(b: Builder) {
  const y = -10.35, w = 1.9;
  b.in([X0, y, 0], Math.PI / 2, () => {
    for (const z of [1.35, 1.85]) { b.box('oak', [0, -0.013, z], [w, 0.026, 0.07], { bevel: 0.004 }); b.trim(() => { for (const s of [-1, 0, 1]) b.lathe('steel', [s * (w / 2 - 0.08), -0.026, z], [[0.008, 0], [0.007, 0.003], [0, 0.004]], 14, [Math.PI / 2, 0, 0]); }); }
    for (const [j, z] of [1.35, 1.85].entries()) for (let k = 0; k < 6; k++) {
      const x = -w / 2 + 0.19 + k * 0.305 + b.uniform(-0.02, 0.02), cw = 0.17 + ((k + j) % 3) * 0.03, ch = 0.24 + ((k * 2 + j) % 3) * 0.03, turn = b.uniform(-0.05, 0.05);
      b.pose([x, -0.0275, z + 0.012], [0, turn, 0], () => {
        b.box((k + j) % 4 === 3 ? 'boxWhite' : 'paper', [0, -0.0008, -ch / 2 + 0.03], [cw, 0.0012, ch], { bevel: 0 });
        const m = INKS[(k + j * 2) % 6], n = INKS[(k + j * 2 + 2) % 6];
        if (k % 3 === 0) { b.box(m, [0, -0.0018, -ch * 0.42 + 0.03], [cw * 0.8, 0.0008, ch * 0.62], { bevel: 0 }); b.cyl(n, [0, -0.0026, -ch * 0.42 + 0.03], cw * 0.24, 0.0008, { segs: 32, rot: [Math.PI / 2, 0, 0] }); }
        else if (k % 3 === 1) for (let i = 0; i < 4; i++) b.box(INKS[(i + k) % 6], [(i - 1.5) * cw * 0.2, -0.0018, -ch * 0.45 + 0.03], [cw * 0.17, 0.0008, ch * (0.3 + 0.13 * i)], { bevel: 0 });
        else { b.cyl(m, [-cw * 0.14, -0.0018, -ch * 0.4 + 0.03], cw * 0.27, 0.0008, { segs: 32, rot: [Math.PI / 2, 0, 0] }); b.cyl(n, [cw * 0.13, -0.0026, -ch * 0.55 + 0.03], cw * 0.24, 0.0008, { segs: 32, rot: [Math.PI / 2, 0, 0] }); }
        b.trim(() => { b.cyl('steel', [0, -0.006, 0], 0.0012, 0.01, { segs: 6, rot: [Math.PI / 2, 0, 0] }); b.sphere(INKS[(k + 1) % 3], [0, -0.012, 0], 0.0062, [1, 1, 1], 14); });
      });
    }
  });
}

/** Test prints dry on a line in front of the windows. */
function dryingLine(b: Builder) {
  const x = 6.35, a: V3 = [x, Y0 + 0.02, 2.2], c: V3 = [x, Y1 - 0.02, 2.2], depth = 0.09, z = (y: number) => { const t = (y - a[1]) / (c[1] - a[1]); return 2.2 - depth * 4 * t * (1 - t); };
  tube(b, 'plasticWhite', sag(a, c, depth, 20), 0.0028, b.segs(8, 5));
  for (const [p, s] of [[a, 1], [c, -1]] as const) { b.cyl('alu', [p[0], p[1] - s * 0.012, p[2]], 0.026, 0.012, { segs: 24, rot: [Math.PI / 2, 0, 0] }); b.cyl('alu', p, 0.006, 0.03, { segs: 12, rot: [Math.PI / 2, 0, 0] }); }
  for (let k = 0; k < 7; k++) {
    const y = Y0 + 0.75 + k * 0.72 + (k % 2) * 0.06, h = 0.42, w = 0.3, top = z(y) - 0.012;
    if (k === 5) continue;
    b.in([x, y, top], -Math.PI / 2, () => {
      // Paper hangs in a soft curve; the print is on the side of the room.
      const curl = 0.02 + 0.012 * Math.sin(k * 2.1), n = 8, side = (m: MaterialName, [u0, u1]: [number, number], [v0, v1]: [number, number], off: number, front: boolean) => {
        const pos: number[] = [], uv: number[] = [], idx: number[] = [];
        for (let i = 0; i <= n; i++) { const v = v0 + ((v1 - v0) * i) / n, t = -v / h, py = curl * Math.sin(t * Math.PI) * 1.4 - curl * t + off; pos.push(u0, py, v, u1, py, v); uv.push(u0, v, u1, v); if (i) { const q = i * 2; if (front) idx.push(q - 2, q, q + 1, q - 2, q + 1, q - 1); else idx.push(q - 2, q + 1, q, q - 2, q - 1, q + 1); } }
        b.mesh(m, pos, uv, idx);
      };
      side('paper', [-w / 2, w / 2], [0, -h], -0.0006, true);
      side('paper', [-w / 2, w / 2], [0, -h], 0.0006, false);
      const m = INKS[k % 6], q = INKS[(k + 2) % 6];
      side(m, [-w / 2 + 0.03, w / 2 - 0.03], [-0.04, -h * (0.45 + 0.08 * (k % 3))], -0.0014, true);
      side(q, [-w / 2 + 0.03, w / 2 - 0.03 - 0.05 * (k % 3)], [-h * 0.74, -h + 0.04], -0.0014, true);
      for (const s of [-1, 1]) b.box('oak', [s * 0.09, 0, 0.012], [0.011, 0.013, 0.07], { bevel: 0.002 });
    });
  }
}
