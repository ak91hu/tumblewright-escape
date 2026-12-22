import type { RGB } from './palette.ts';
import type { V3 } from './builder.ts';

export interface SunSetup { /** Direction of travel, Blender axes. */ dir: V3; energy: number; color: RGB; sky: number; clouds: number; warmth: number; /** Thunderstorm at dusk; `dir` is the direction of the lightning. */ storm?: boolean }
export const OFFICE_SUN: SunSetup = { dir: [-0.72, -0.5, -0.27], energy: 11.5, color: [1, 0.86, 0.68], sky: 1.9, clouds: 0.2, warmth: 0.12 };
/** What the windows show. The light in the rooms is made for eyes that are used to them; outside the same eyes would only see white. */
export const OFFICE_VIEW: SunSetup = { ...OFFICE_SUN, sky: 0.95, clouds: 0.55, warmth: 0.75 };
export const STORM: SunSetup = { dir: [-0.42, -0.8, -0.42], energy: 0.12, color: [0.78, 0.83, 1], sky: 1, clouds: 1, warmth: 0, storm: true };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return mix(mix(hash(ix, iy), hash(ix + 1, iy), u), mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v);
}
const fbm = (x: number, y: number) => noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.26 + noise(x * 4.3, y * 4.3) * 0.14 + noise(x * 9, y * 9) * 0.1;

/** Sky radiance for a Blender-space direction. Used for the backdrop, the reflections and the light baker alike. */
export function skyRadiance([x, y, z]: V3, s: SunSetup): RGB {
  if (s.storm) return stormRadiance(x, y, z);
  const len = Math.hypot(...s.dir), cos = -(x * s.dir[0] + y * s.dir[1] + z * s.dir[2]) / len, facing = Math.max(0, cos);
  const up = Math.max(0, z), horizon = (1 - up) ** 5;
  if (z < -0.02) return [0.13 * s.sky, 0.13 * s.sky, 0.1 * s.sky];
  const warm = s.warmth * horizon * (0.45 + 0.55 * facing);
  let c: RGB = [
    mix(mix(0.12, 0.2, up), 0.75 + 0.45 * warm, horizon), mix(mix(0.28, 0.36, up), 0.78 + 0.02 * warm, horizon), mix(mix(0.62, 0.66, up), 0.86 - 0.42 * warm, horizon),
  ];
  const glow = facing ** 8 * 0.5 + facing ** 90 * 3 + facing ** 1200 * 14;
  c = c.map((v, i) => v + glow * s.color[i] * (i === 2 ? 0.8 : 1)) as RGB;
  if (s.clouds > 0 && z > 0.01) {
    const k = 1 / (z + 0.12), cloud = smooth(0.62 - 0.2 * s.clouds, 0.95 - 0.15 * s.clouds, fbm(x * k * 1.6 + 7, y * k * 0.8 + 3)) * smooth(0.01, 0.12, z) * 0.75;
    const lit = 0.8 + 0.5 * facing;
    c = c.map((v, i) => mix(v, lit * [1, 0.9 - 0.12 * s.warmth, 0.86 - 0.3 * s.warmth][i], cloud)) as RGB;
  }
  return c.map((v) => v * s.sky) as RGB;
}

const unit = ([x, y, z]: V3): V3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
const BOLT_GLOW = unit([230, 495, 258]), FIRE_GLOW = unit([-25, 140, 6]), CITY_GLOW = unit([110, 225, 4]);
/** Charcoal clouds, a pale glow around the lightning and the fires of the city on the horizon. */
function stormRadiance(x: number, y: number, z: number): RGB {
  if (z < -0.02) return [0.02, 0.021, 0.02];
  const up = Math.max(0, z), k = 1 / (up + 0.2), n = fbm(x * k * 1.5 + 11, y * k * 1.1 + 5), torn = fbm(x * k * 4.2 + 2, y * k * 3.1);
  const cloud = mix(0.5, 1.75, smooth(0.28, 0.75, n * 0.75 + torn * 0.25)), rise = smooth(0, 0.65, up);
  const base: RGB = [mix(0.085, 0.018, rise), mix(0.084, 0.021, rise), mix(0.08, 0.026, rise)];
  const lobe = (d: V3, lo: number) => smooth(lo, 1, x * d[0] + y * d[1] + z * d[2]) ** 2, low = 1 - smooth(0, 0.25, up);
  const bolt = lobe(BOLT_GLOW, 0.75) * 0.3, fire = (lobe(FIRE_GLOW, 0.72) * 0.1 + lobe(CITY_GLOW, 0.86) * 0.12) * low;
  return [(base[0] + bolt * 0.52 + fire * 0.85) * cloud, (base[1] + bolt * 0.56 + fire * 0.32) * cloud, (base[2] + bolt * 0.8 + fire * 0.07) * cloud];
}
