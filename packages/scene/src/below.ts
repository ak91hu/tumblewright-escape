import type { Builder, V3 } from './builder.ts';
import { glazing } from './fittings.ts';
import type { MaterialName } from './palette.ts';
import { FIRE_DOOR, WELL } from './stairs.ts';

/** The three rooms below the office have the same walls. All are built with their floor at 0 and then lowered. */
export const BELOW = { x0: -0.8, x1: 7.2, y0: FIRE_DOOR.y, y1: -5.8, h: 2.95 };
export const DISPATCH = { ...BELOW, z: -WELL.storey }, STUDIO = { ...BELOW, z: -2 * WELL.storey }, CANTEEN = { ...BELOW, z: -3 * WELL.storey };
/** The rooms below the office, from the top. */
export type Lower = 'dispatch' | 'studio' | 'canteen';
/** The room below the office at the height `z`, as long as that is not in the stairwell. */
export const lowerAt = (z: number): Lower | undefined => (z < STUDIO.z ? 'canteen' : z < DISPATCH.z ? 'studio' : z < 0 ? 'dispatch' : undefined);
/** Roller grilles that close the flight down from the landings of the upper two: middle of the opening and its floor. */
export const GATES = { dispatch: { x: -0.825, y: WELL.y1 - 1.64, z: DISPATCH.z, w: 2.05, h: 2.5 }, studio: { x: -0.825, y: WELL.y1 - 1.64, z: STUDIO.z, w: 2.05, h: 2.5 } };
/** Where the consoles stand: out of the look from the door to the stations and to the frames. */
export const CONSOLE_BELOW = { dispatch: { x: 1.35, y: -7.9 }, studio: { x: 2.75, y: -10.1 }, canteen: { x: 2.7, y: -9.45 } };
export const volumeBelow = (z: number) => ({ min: [BELOW.x0, BELOW.y0, z] as V3, max: [BELOW.x1, BELOW.y1, z + BELOW.h] as V3, res: [26, 20, 10] as V3 });

const { x0: X0, x1: X1, y0: Y0, y1: Y1, h: H } = BELOW, CX = (X0 + X1) / 2, CY = (Y0 + Y1) / 2, W = X1 - X0, D = Y1 - Y0, TOP = H + 0.06;

/** Floor, walls, door opening and window front; `z0` is where the walls begin, for rooms with a panelled base. */
export function shellBelow(b: Builder, floor: MaterialName, [south, west, north]: MaterialName[], base: MaterialName) {
  const { x, w, h } = FIRE_DOOR, l = x - w / 2, r = x + w / 2;
  b.plane(floor, [CX, CY, 0], [W, D]);
  b.solid([CX, CY, -0.1], [W + 0.4, D + 0.4, 0.2]);
  b.box(south, [(X0 + l) / 2, Y0 - 0.05, TOP / 2], [l - X0, 0.1, TOP], { bevel: 0, solid: true });
  b.box(south, [(r + X1) / 2, Y0 - 0.05, TOP / 2], [X1 - r, 0.1, TOP], { bevel: 0, solid: true });
  b.box(south, [x, Y0 - 0.05, (h + TOP) / 2], [w, 0.1, TOP - h], { bevel: 0 });
  b.box(west, [X0 - 0.1, CY, TOP / 2], [0.2, D + 0.2, TOP], { bevel: 0, solid: true });
  b.box(north, [CX, Y1 + 0.1, TOP / 2], [W, 0.2, TOP], { bevel: 0, solid: true });
  b.box(base, [(X0 + l - 0.06) / 2, Y0 + 0.007, 0.06], [l - X0 - 0.06, 0.014, 0.12], { bevel: 0.003 });
  b.box(base, [(r + 0.06 + X1) / 2, Y0 + 0.007, 0.06], [X1 - r - 0.06, 0.014, 0.12], { bevel: 0.003 });
  b.box(base, [X0 + 0.007, CY, 0.06], [0.014, D, 0.12], { bevel: 0.003 });
  b.box(base, [CX, Y1 - 0.007, 0.06], [W, 0.014, 0.12], { bevel: 0.003 });
  b.box('alu', [x, Y0 - 0.1, 0], [w, 0.24, 0.008], { bevel: 0.0015 });
  const posts = [0, 1, 2, 3, 4].map((i) => Math.min(Y1 - 0.03, Y0 + 0.04 + i * 1.55));
  for (const y of posts) b.box('anthracite', [X1, y, H / 2], [0.14, 0.06, H], { bevel: 0.003 });
  glazing(b, X1, posts, H, (i) => i === 3);
  for (const z of [0.05, H - 0.05]) b.box('anthracite', [X1, CY, z], [0.16, D, 0.1], { bevel: 0.003 });
  b.wall('glass', [X1, CY, H / 2], [D, H], -Math.PI / 2);
  b.solid([X1 + 0.05, CY, H / 2], [0.3, D, H]);
  if (!b.baking) return;
  b.box('anthracite', [CX, CY, TOP + 0.05], [W + 0.6, D + 0.6, 0.1], { bevel: 0 });
  b.box('fireDoor', [x, Y0 - 0.06, h / 2], [w, 0.04, h], { bevel: 0 });
}

/** Small display on the wall of the door, with its cable up to the ceiling. */
export function lockBelow(b: Builder, id: string, m: MaterialName) {
  b.box(m, [1.28, Y0 + 0.02, 1.4], [0.37, 0.04, 0.25], { round: 0.009 });
  b.label(id, [1.28, Y0 + 0.0408, 1.4], [0.33, 0.21], Math.PI);
  b.cyl('alu', [1.28, Y0 + 0.012, 2.24], 0.009, 1.43, { segs: 10 });
  b.trim(() => { for (const z of [1.7, 2.2, 2.7]) b.box('alu', [1.28, Y0 + 0.012, z], [0.04, 0.024, 0.016], { bevel: 0.003 }); });
  b.anchor('lock', [1.28, Y0 + 0.05, 1.4]);
  b.anchor('door', [FIRE_DOOR.x, Y0, 1.05]);
  b.anchor('entry', [FIRE_DOOR.x, Y0 + 0.75, 0]);
}

/** Stool with a round seat on four legs that spread towards the floor. */
export function stool(b: Builder, x: number, y: number, leather: MaterialName, stairSteel: MaterialName, yaw = 0) {
  const h = 0.66, seat = 'leather', frame = 'stairSteel';
  b.loose('stool', [x, y, 0], yaw, () => b.in([0, 0, 0], 0, () => {
    b.lathe(seat, [0, 0, h], [[0, -0.034], [0.15, -0.034], [0.163, -0.026], [0.168, -0.014], [0.163, -0.003], [0.14, 0], [0.08, -0.005], [0, -0.007]], 40);
    b.cyl(frame, [0, 0, h - 0.041], 0.135, 0.014, { segs: 32 });
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      const lean = 0.075, len = h - 0.048;
      b.cyl(frame, [s * 0.128, e * 0.128, len / 2], 0.011, len + 0.0005, { segs: 14, rot: [e * lean, -s * lean, 0] });
      b.trim(() => b.cyl('rubber', [s * (0.128 + (len / 2) * lean), e * (0.128 + (len / 2) * lean), 0.008], 0.0145, 0.014, { segs: 14 }));
    }
    for (const s of [-1, 1]) { b.cyl(frame, [s * 0.138, 0, 0.2], 0.007, 0.275, { segs: 10, rot: [Math.PI / 2, 0, 0] }); b.cyl(frame, [0, s * 0.135, 0.25], 0.007, 0.27, { segs: 10, rot: [0, Math.PI / 2, 0] }); }
    b.solid([0, 0, h / 2], [0.32, 0.32, h]);
  }), { paint: { leather, stairSteel } });
}
