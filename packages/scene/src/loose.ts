import type { Builder, V3 } from './builder.ts';
import type { MaterialName } from './palette.ts';
import { book } from './fittings.ts';
import { barStool } from './joinery.ts';
import { stool } from './below.ts';
import { bottle, bunch, chair, crumpled, headphones, jar, keyboard, laptop, monitor, mug, obstacle, plant, plate, sideTable, vase, wasteBasket } from './props.ts';

/** What a surface sounds and feels like. The order is the number that the models carry for it. */
export const STUFF = ['soft', 'stone', 'wood', 'metal', 'glass', 'paper', 'plastic', 'ceramic'] as const;
export type Stuff = (typeof STUFF)[number];
const MADE_OF: [Stuff, RegExp][] = [
  ['soft', /^(carpet|felt|fabric|leather|rubber|cork|grass|mud|cloth)/], ['glass', /glass/i], ['paper', /^(cardboard|boxWhite|paper|book|note)/],
  ['wood', /^(oak|laminate|parquet|benchWood|plywood)/], ['metal', /^(alu|anthracite|steel|chrome|brushed|stairSteel|binMetal|brass|cabinetGrey|fireDoor|robot|enamel)/], ['plastic', /^(plastic|screenOff|panel)/],
];
export const stuffOf = (m: MaterialName): Stuff => MADE_OF.find(([, names]) => names.test(m))?.[0] ?? 'stone';

/** A box, or with `round` an upright cylinder of the diameter size[0]. In the axes of the thing, whose foot is the origin. */
export interface Shape { at: V3; size: V3; round?: boolean; rot?: V3 }
export interface Kind {
  build: (b: Builder) => void;
  stuff: Stuff;
  /** Kilograms. */
  mass: number;
  shapes: Shape[];
  /** Height of the centre of mass; without it the shapes decide. */
  balance?: number;
  grip?: number;
  bounce?: number;
  /** Rolls on castors as long as it stands. */
  castors?: boolean;
  /** Too large to be carried: it is dragged over the floor. */
  drag?: boolean;
  /** Speed in m/s at which an impact on something hard breaks it. */
  tough?: number;
  /** The parts that burst, and into how many pieces. */
  brittle?: MaterialName[];
  shards?: number;
  /** What is left of it as one piece. */
  rest?: string;
}

const box = (at: V3, size: V3, rot?: V3): Shape => ({ at, size, ...(rot && { rot }) }), tube = (z: number, d: number, h: number, at: [number, number] = [0, 0]): Shape => ({ at: [...at, z], size: [d, d, h], round: true });
const swivel: Shape[] = [tube(0.045, 0.56, 0.09), tube(0.25, 0.1, 0.34), box([0, 0, 0.47], [0.48, 0.47, 0.1]), box([0, -0.235, 0.78], [0.42, 0.07, 0.5], [0.1, 0, 0])];
const pot: Shape[] = [tube(0.22, 0.33, 0.44)];
const screen: Shape[] = [box([0, 0.06, 0.005], [0.24, 0.19, 0.01]), box([0, 0.06, 0.16], [0.05, 0.03, 0.3]), box([0, 0.012, 0.312], [0.62, 0.06, 0.37])];
const around = (r: number, h: number, thick: number, n = 8): Shape[] => Array.from({ length: n }, (_, k) => { const a = (k / n) * 2 * Math.PI; return box([r * Math.cos(a), r * Math.sin(a), h / 2], [thick, 2 * r * Math.tan(Math.PI / n), h], [0, 0, a]); });

export const LOOSE: Record<string, Kind> = {
  chair: { build: (b) => chair(b, 0, 0, 0), stuff: 'plastic', mass: 13, balance: 0.36, castors: true, drag: true, shapes: [...swivel, ...[-1, 1].map((s) => box([s * 0.27, 0, 0.66], [0.06, 0.26, 0.05]))] },
  chairBare: { build: (b) => chair(b, 0, 0, 0, { arms: false }), stuff: 'plastic', mass: 11, balance: 0.35, castors: true, drag: true, shapes: swivel },
  barStool: { build: (b) => barStool(b, 0, 0), stuff: 'metal', mass: 7, balance: 0.42, drag: true, shapes: [tube(0.012, 0.4, 0.024), tube(0.36, 0.06, 0.68), tube(0.75, 0.36, 0.09)] },
  stool: { build: (b) => stool(b, 0, 0, 'leather', 'stairSteel'), stuff: 'metal', mass: 5, balance: 0.4, drag: true, shapes: [tube(0.635, 0.35, 0.05), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => box([x * 0.15, y * 0.15, 0.3], [0.024, 0.024, 0.6], [y * 0.075, -x * 0.075, 0]))] },
  plant: { build: (b) => plant(b, 0, 0), stuff: 'ceramic', mass: 9, balance: 0.24, drag: true, shapes: [...pot, tube(0.8, 0.12, 0.7)], tough: 2.6, brittle: ['pot'], shards: 13, rest: 'plantBare' },
  plantTall: { build: (b) => plant(b, 0, 0, 0, { h: 1.18 }), stuff: 'ceramic', mass: 10, balance: 0.25, drag: true, shapes: [...pot, tube(0.9, 0.12, 0.9)], tough: 2.6, brittle: ['pot'], shards: 13, rest: 'plantBare' },
  /** Roots and soil hold together for a while without their pot. */
  plantBare: { build: (b) => { b.lathe('soil', [0, 0, 0], [[0, 0], [0.12, 0.004], [0.143, 0.06], [0.152, 0.3], [0.156, 0.395], [0.13, 0.413], [0, 0.415]], 26); b.in([0, 0, 0], 0, () => plant(b, 0, 0, 0, { only: 'blades' })); }, stuff: 'soft', mass: 6, drag: true, grip: 0.9, shapes: [tube(0.2, 0.3, 0.4), tube(0.75, 0.16, 0.7)] },
  mug: { build: (b) => mug(b, 0, 0, 0, 'ceramic', 0), stuff: 'ceramic', mass: 0.34, bounce: 0.2, shapes: [tube(0.0475, 0.084, 0.095), box([0.056, 0, 0.05], [0.03, 0.012, 0.055])], tough: 3.1, brittle: ['ceramic'], shards: 9 },
  plate: { build: plate, stuff: 'ceramic', mass: 0.4, shapes: [tube(0.004, 0.15, 0.008), tube(0.013, 0.234, 0.011)], tough: 2.7, brittle: ['ceramic'], shards: 11 },
  jar: { build: jar, stuff: 'glass', mass: 0.6, shapes: [tube(0.08, 0.12, 0.16)], tough: 2.9, brittle: ['tubeGlass'], shards: 12, rest: 'spill' },
  spill: { build: (b) => { b.lathe('coffee', [0, 0, 0], [[0.118, 0], [0.09, 0.006], [0.05, 0.017], [0.02, 0.024], [0, 0.025]], 26); b.cyl('cork', [0.07, 0.05, 0.026], 0.05, 0.028, { segs: 24, rot: [0.3, -0.2, 0] }); }, stuff: 'soft', mass: 0.4, grip: 1.2, shapes: [tube(0.01, 0.2, 0.02)] },
  vase: { build: (b) => { vase(b); bunch(b, 0.03); }, stuff: 'glass', mass: 1.1, balance: 0.09, shapes: [tube(0.13, 0.12, 0.26)], tough: 2.4, brittle: ['tubeGlass'], shards: 16, rest: 'bunch' },
  bunch: { build: (b) => b.pose([0, -0.22, 0.05], [-1.5, 0, 0], () => bunch(b, 0)), stuff: 'soft', mass: 0.15, grip: 1, shapes: [box([0, 0, 0.03], [0.1, 0.42, 0.06])] },
  bottle: { build: bottle, stuff: 'metal', mass: 0.5, bounce: 0.3, balance: 0.09, shapes: [tube(0.09, 0.07, 0.18), tube(0.215, 0.04, 0.06)] },
  monitor: { build: (b) => b.in([0, 0, -0.749], 0, () => monitor(b, 0, 0, -1)), stuff: 'plastic', mass: 4.6, balance: 0.17, shapes: screen, tough: 2.5, brittle: ['screenOff'], shards: 14, rest: 'monitorBroken' },
  monitorBroken: { build: (b) => b.in([0, 0, -0.749], 0, () => monitor(b, 0, 0, -1, 'cracked')), stuff: 'plastic', mass: 4.5, balance: 0.17, shapes: screen },
  keyboard: { build: (b) => b.in([0, 0, -0.75], 0, () => keyboard(b, 0, 0, 0)), stuff: 'plastic', mass: 0.7, bounce: 0.15, shapes: [box([0, 0, 0.009], [0.44, 0.135, 0.018])] },
  laptop: { build: (b) => b.in([0, 0, -0.749], 0, () => laptop(b, 0, 0, 0)), stuff: 'metal', mass: 1.5, shapes: [box([0, 0, 0.0088], [0.32, 0.22, 0.0165])] },
  headphones: { build: (b) => b.in([0, 0, -0.75], 0, () => headphones(b, 0, 0, 0)), stuff: 'plastic', mass: 0.3, bounce: 0.2, shapes: [box([0, 0.05, 0.038], [0.19, 0.19, 0.07])] },
  flipchart: { build: (b) => b.in([0, 0, 0.007], 0, () => obstacle(b, 'flipchart')), stuff: 'metal', mass: 8, drag: true, shapes: [box([0, 0, 1.15], [0.45, 0.03, 0.72], [-0.14, 0, 0]), ...[-1, 1].map((s) => box([s * 0.19, -0.057, 0.77], [0.022, 0.022, 1.46], [-0.14, 0, 0])), box([0, 0.126, 0.75], [0.022, 0.022, 1.4], [0.105, 0, 0]), tube(0.006, 0.03, 0.012, [-0.19, -0.165]), tube(0.006, 0.03, 0.012, [0.19, -0.165]), tube(0.006, 0.03, 0.012, [0, 0.206])] },
  sideTable: { build: sideTable, stuff: 'metal', mass: 6, balance: 0.3, drag: true, shapes: [tube(0.008, 0.32, 0.016), tube(0.28, 0.05, 0.54), tube(0.553, 0.5, 0.022)] },
  basket: { build: wasteBasket, stuff: 'metal', mass: 1.2, bounce: 0.2, shapes: [tube(0.018, 0.24, 0.012), ...around(0.132, 0.33, 0.006)] },
  ball: { build: (b) => crumpled(b, [0, 0, 0.036], 0.036, 5), stuff: 'paper', mass: 0.03, bounce: 0.3, grip: 0.8, shapes: [{ at: [0, 0, 0.036], size: [0.066, 0.066, 0.05], round: true }] },
  book: { build: (b) => b.pose([0, 0, 0.014], [0, Math.PI / 2, 0], () => b.in([0, 0, -0.075], 0, () => book(b, 'bookA', [0.028, 0.21, 0.15]))), stuff: 'paper', mass: 0.5, shapes: [box([0, 0, 0.014], [0.15, 0.21, 0.028])] },
};
/** Seconds between two frames of what the flood does to the things near the door (tools/assets/burst.mjs). */
export const SWEPT = { step: 1 / 20, seconds: 12 };
