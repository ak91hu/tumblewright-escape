// Computes the flood that breaks through the fire door and writes it as a vertex animation texture: 144 frames of
// 104 x 140 points in one picture. Red: depth of the water, green and blue: its slope along x and y, alpha: foam.
// The shallow water equations run on a 5 cm grid (finite volumes, HLL fluxes, Manning friction); the furniture of the
// office stands in the way. What floats along is written as tracks.
// What stands in the way is swept along by swept.mjs. `only` leaves out the picture.
// Usage: node tools/assets/burst.mjs <folder> [only]   -> burst.vat.png, burst.tracks.json, burst.swept.*
import { mkdirSync, writeFileSync } from 'node:fs';
import { Builder, buildOffice, BURST, burstTime, CARGO, field, FIRE_DOOR, FLOATS, floodLevel, N, rng, SWEPT, WEIR, WELL } from '../../packages/scene/src/index.ts';
import { png } from './png.mjs';
import { writeSwept } from './swept.mjs';

const { columns, rows, points: [w, h], size: [width, depth], seconds, height, slope } = BURST, frames = columns * rows;
const D = 0.05, W = Math.round(width / D), H = Math.round(depth / D), G = 9.81, DRY = 1e-3, ROUGH = 0.028 ** 2;
const x0 = BURST.x - width / 2, y0 = FIRE_DOOR.y - 0.2;

// Everything that reaches down to the floor is a wall; tables and chairs only have thin legs.
const wall = new Uint8Array(W * H), b = new Builder();
buildOffice(b);
for (const s of b.solids) {
  const low = s.center[1] - s.half[1], top = s.center[1] + s.half[1], table = Math.abs(top - 0.8) < 0.02 || (s.half[0] === 0.25 && s.half[2] === 0.25);
  if (low > 0.1 || top < 0.15 || table) continue;
  const cos = Math.cos(s.yaw), sin = Math.sin(s.yaw);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const dx = x0 + (i + 0.5) * D - s.center[0], dy = y0 + (j + 0.5) * D + s.center[2];
    if (Math.abs(dx * cos + dy * sin) < s.half[0] && Math.abs(dy * cos - dx * sin) < s.half[2]) wall[j * W + i] = 1;
  }
}
// The wall of the stairwell with the opening of the door.
const door = (i) => Math.abs((i + 0.5) * D + x0 - FIRE_DOOR.x) < FIRE_DOOR.w / 2 - 0.04;
const core = (i) => Math.abs((i + 0.5) * D + x0 - (WELL.x0 + WELL.x1) / 2) < (WELL.x1 - WELL.x0) / 2 + 0.15;
for (let j = 0; j < Math.round(0.2 / D); j++) for (let i = 0; i < W; i++) if (core(i)) wall[j * W + i] = door(i) ? 0 : 1;
// Beside the core the office goes on; the water runs off there.
const away = (i) => !core(i);

// No floor is even: the water finds its way faster in some places, which breaks the front into tongues.
const coarse = field(8, 4), fine = field(32, 3), look = (f, x, y) => f[(Math.floor(y * N) & (N - 1)) * N + (Math.floor(x * N) & (N - 1))];
const uneven = Float64Array.from({ length: W * H }, (_, c) => { const x = (c % W) * D, y = Math.floor(c / W) * D; return Math.exp((look(coarse, x * 0.16, y * 0.16) - 0.5) * 7 + (look(fine, x * 0.12, y * 0.12) - 0.5) * 4); });

let q = new Float64Array(W * H * 3), next = new Float64Array(W * H * 3);
const foam = new Float64Array(W * H), carried = new Float64Array(W * H), noise = rng(12);
/** HLL flux across a face; `a` is the momentum normal to it, `t` the one along it. */
const F = [0, 0, 0];
function flux(hl, al, tl, hr, ar, tr) {
  F[0] = F[1] = F[2] = 0;
  if (hl < DRY && hr < DRY) return;
  const ul = hl > DRY ? al / hl : 0, ur = hr > DRY ? ar / hr : 0, vl = hl > DRY ? tl / hl : 0, vr = hr > DRY ? tr / hr : 0, cl = Math.sqrt(G * hl), cr = Math.sqrt(G * hr);
  const sl = hl < DRY ? ur - 2 * cr : Math.min(ul - cl, ur - cr), sr = hr < DRY ? ul + 2 * cl : Math.max(ul + cl, ur + cr);
  const fl = [hl * ul, hl * ul * ul + (G * hl * hl) / 2, hl * ul * vl], fr = [hr * ur, hr * ur * ur + (G * hr * hr) / 2, hr * ur * vr];
  if (sl >= 0) { F[0] = fl[0]; F[1] = fl[1]; F[2] = fl[2]; return; }
  if (sr <= 0) { F[0] = fr[0]; F[1] = fr[1]; F[2] = fr[2]; return; }
  const k = 1 / (sr - sl);
  F[0] = (sr * fl[0] - sl * fr[0] + sl * sr * (hr - hl)) * k;
  F[1] = (sr * fl[1] - sl * fr[1] + sl * sr * (hr * ur - hl * ul)) * k;
  F[2] = (sr * fl[2] - sl * fr[2] + sl * sr * (hr * vr - hl * vl)) * k;
}
function step(dt, t) {
  next.set(q);
  const k = dt / D;
  for (let j = 0; j < H; j++) for (let i = 0; i <= W; i++) {
    const l = j * W + i - 1, r = l + 1, a = i > 0 && !wall[l], c = i < W && !wall[r];
    if (!a && !c) continue;
    const L = a ? l * 3 : r * 3, R = c ? r * 3 : l * 3, ml = a ? 1 : -1, mr = c ? 1 : -1;
    if (q[L] < DRY && q[R] < DRY) continue;
    flux(q[L], ml * q[L + 1], q[L + 2], q[R], mr * q[R + 1], q[R + 2]);
    if (a) { next[l * 3] -= k * F[0]; next[l * 3 + 1] -= k * F[1]; next[l * 3 + 2] -= k * F[2]; }
    if (c) { next[r * 3] += k * F[0]; next[r * 3 + 1] += k * F[1]; next[r * 3 + 2] += k * F[2]; }
  }
  // The stairwell behind the door empties itself; more water falls down the shaft and keeps it high. The leaf swings open within 0.6 s.
  const head = Math.max(0, floodLevel(t)), open = Math.min(1, t / 0.6), depthIn = head * (1 - WEIR), speed = Math.sqrt(G * depthIn) * 1.65;
  for (let j = 0; j <= H; j++) for (let i = 0; i < W; i++) {
    const l = (j - 1) * W + i, r = l + W, a = j > 0 && !wall[l], c = j < H && !wall[r], inflow = j === 0 && door(i) && depthIn > 0.01;
    if (!a && !c) continue;
    const L = a ? l * 3 : r * 3, R = c ? r * 3 : l * 3, ml = a ? 1 : -1, mr = c ? 1 : -1;
    if (inflow) {
      const pulse = 1 + 0.1 * Math.sin(t * 7 + i * 0.7) + 0.06 * Math.sin(t * 17 + i * 1.9), hi = depthIn * open * pulse;
      flux(hi, hi * speed, hi * (0.5 * Math.sin(t * 5.3) + 0.35 * Math.sin(t * 11 + i * 0.4)), q[R], q[R + 2], q[R + 1]);
    } else { if (q[L] < DRY && q[R] < DRY) continue; flux(q[L], ml * q[L + 2], q[L + 1], q[R], mr * q[R + 2], q[R + 1]); }
    if (a) { next[l * 3] -= k * F[0]; next[l * 3 + 2] -= k * F[1]; next[l * 3 + 1] -= k * F[2]; }
    if (c) { next[r * 3] += k * F[0]; next[r * 3 + 2] += k * F[1]; next[r * 3 + 1] += k * F[2]; }
  }
  for (let c = 0; c < W * H; c++) {
    const o = c * 3, d = next[o];
    if (!(d > DRY)) { next[o] = Math.max(0, d || 0); next[o + 1] = next[o + 2] = 0; continue; }
    const v = Math.hypot(next[o + 1], next[o + 2]) / d, f = 1 / (1 + (dt * G * ROUGH * uneven[c] * v) / d ** (4 / 3));
    // Eddies turn the flow to and fro where it is fast.
    const x = c % W, y = Math.floor(c / W), a = Math.sin(x * 0.31 + t * 6.1 + Math.sin(y * 0.23 - t * 3.7) * 2) * Math.sin(y * 0.37 - t * 7.3) * Math.min(v, 3) * 1.1 * dt, mx = next[o + 1] * f, my = next[o + 2] * f;
    next[o + 1] = mx - my * a; next[o + 2] = my + mx * a;
  }
  for (let i = 0; i < W; i++) if (away(i)) for (let j = 0; j < 4; j++) for (let n = 0; n < 3; n++) next[(j * W + i) * 3 + n] *= 1 - 0.1 * (4 - j) / 4;
  [q, next] = [next, q];
}
const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H || wall[j * W + i] ? 0 : q[(j * W + i) * 3]);
/** Foam is made where the water breaks, travels with it and dies away. */
function froth(dt) {
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = j * W + i, d = q[c * 3];
    if (d < DRY) { carried[c] = 0; continue; }
    const u = q[c * 3 + 1] / d, v = q[c * 3 + 2] / d, x = Math.min(W - 1.01, Math.max(0, i - (u * dt) / D)), y = Math.min(H - 1.01, Math.max(0, j - (v * dt) / D)), a = Math.floor(x), e = Math.floor(y), fx = x - a, fy = y - e;
    const old = (foam[e * W + a] * (1 - fx) + foam[e * W + a + 1] * fx) * (1 - fy) + (foam[(e + 1) * W + a] * (1 - fx) + foam[(e + 1) * W + a + 1] * fx) * fy;
    const steep = Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * D), froude = Math.hypot(u, v) / Math.sqrt(G * d);
    const made = Math.max(0, steep - 0.22) * 3.2 + Math.max(0, froude - 2.2) * 0.22 * Math.min(1, d / 0.03) + (d < 0.04 && Math.hypot(u, v) > 0.8 ? 2 : 0);
    carried[c] = Math.min(1, old * Math.exp(-dt / 0.75) + made * dt * (0.5 + noise()));
  }
  foam.set(carried);
}

// Things that are washed into the office. They follow the water where it is deep enough and drag on the carpet elsewhere.
const r = rng(5), cargo = CARGO.map((kind, n) => ({ ...FLOATS[kind], x: FIRE_DOOR.x + (r() - 0.5) * 0.5, y: FIRE_DOOR.y, vx: 0, vy: 0, yaw: r() * 6.28, spin: (r() - 0.5) * 5, start: 0.25 + n * 0.19 + r() * 0.15 })), tracks = cargo.map(() => []);
function drift(dt, t) {
  for (const c of cargo) {
    if (t < c.start) continue;
    const i = Math.floor((c.x - x0) / D), j = Math.floor((c.y - y0) / D), o = (j * W + i) * 3, d = at(i, j), u = d > DRY ? q[o + 1] / d : 0, v = d > DRY ? q[o + 2] / d : 0;
    const pull = d > c.draft ? 5 : d > c.draft / 3 ? 1.5 : 0, rub = (d > c.draft ? 0.15 : 6) + 8 * Math.max(0, t - seconds + 1.5);
    c.vx += (pull * (u * 0.92 - c.vx) - rub * c.vx) * dt;
    c.vy += (pull * (v * 0.92 - c.vy) - rub * c.vy) * dt;
    c.spin *= Math.exp(-dt * (d > c.draft ? 0.5 : 7));
    for (const e of cargo) if (e !== c && t > e.start) { const dx = c.x - e.x, dy = c.y - e.y, l = Math.hypot(dx, dy), m = c.radius + e.radius; if (l < m && l > 0) { c.x += (dx / l) * (m - l) * 0.5; c.y += (dy / l) * (m - l) * 0.5; } }
    const free = (x, y) => { for (let k = 0; k < 8; k++) if (wall[Math.floor((y + Math.sin(k * 0.785) * c.radius - y0) / D) * W + Math.floor((x + Math.cos(k * 0.785) * c.radius - x0) / D)]) return false; return true; };
    const inDoor = c.y < FIRE_DOOR.y + 0.3;
    if (inDoor || free(c.x + c.vx * dt, c.y)) c.x += c.vx * dt; else { c.vx *= -0.3; c.spin += c.vy; }
    if (inDoor || free(c.x, c.y + c.vy * dt)) c.y += c.vy * dt; else { c.vy *= -0.3; c.spin -= c.vx; }
    if (inDoor) c.x = Math.min(FIRE_DOOR.x + 0.3, Math.max(FIRE_DOOR.x - 0.3, c.x));
    c.yaw += c.spin * dt;
  }
}

const P = columns * w, pixels = new Uint8Array(P * rows * h * 4), byte = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255), clean = (v) => Math.round(v * 1000) / 1000;
/** Depth of the water at a place in metres, blended between the cells. Walls repeat their neighbours, so no edge shows. */
const blend = (f, x, y) => {
  const a = Math.min(W - 1.001, Math.max(0, x / D - 0.5)), e = Math.min(H - 1.001, Math.max(0, y / D - 0.5)), i = Math.floor(a), j = Math.floor(e), fx = a - i, fy = e - j;
  return (f(i, j) * (1 - fx) + f(i + 1, j) * fx) * (1 - fy) + (f(i, j + 1) * (1 - fx) + f(i + 1, j + 1) * fx) * fy;
};
/** Depth and speed on every third point, for what the water carries off: one picture for each frame of SWEPT. */
const COARSE = 3, w3 = Math.floor(W / COARSE), h3 = Math.floor(H / COARSE), flow = [];
const sample = () => { const a = new Float32Array(w3 * h3 * 3); for (let j = 0; j < h3; j++) for (let i = 0; i < w3; i++) { const o = ((j * COARSE + 1) * W + i * COARSE + 1) * 3, d = q[o]; a.set(d > DRY ? [d, q[o + 1] / d, q[o + 2] / d] : [0, 0, 0], (j * w3 + i) * 3); } return a; };
const water = (time, x, y) => {
  const i = Math.floor((x - x0) / D / COARSE), j = Math.floor((y - y0) / D / COARSE), f = Math.min(flow.length - 1, Math.floor(time / SWEPT.step));
  return i < 0 || j < 0 || i >= w3 || j >= h3 ? [0, 0, 0] : flow[f].subarray((j * w3 + i) * 3, (j * w3 + i) * 3 + 3);
};
const only = process.argv[3] === 'only';
let t = 0, most = 0;
for (let f = 0; f < frames; f++) {
  const end = burstTime(f);
  while (t < end - 1e-9) {
    let fast = 4;
    for (let c = 0; c < W * H; c++) if (q[c * 3] > DRY) fast = Math.max(fast, Math.max(Math.abs(q[c * 3 + 1]), Math.abs(q[c * 3 + 2])) / q[c * 3] + Math.sqrt(G * q[c * 3]));
    const dt = Math.min((0.4 * D) / fast, end - t);
    step(dt, t); froth(dt); drift(dt, t);
    t += dt;
    while (flow.length * SWEPT.step <= t) flow.push(sample());
  }
  if (only) continue;
  // The water reaches a little into the walls, where nobody sees it: otherwise it would slope down before them.
  const deep = (i, j) => { if (!wall[j * W + i]) return at(i, j); let m = 0; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) m = Math.max(m, at(i + x, j + y) * 0.96); return m; }, white = (i, j) => foam[j * W + i];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = ((i + 0.5) / w) * width, y = ((j + 0.5) / h) * depth, e = width / w, z = (blend(deep, x - e / 4, y) + blend(deep, x + e / 4, y) + blend(deep, x, y - e / 4) + blend(deep, x, y + e / 4)) / 4;
    most = Math.max(most, z);
    pixels.set([byte((z - height[0]) / (height[1] - height[0])), byte((blend(deep, x + e / 2, y) - blend(deep, x - e / 2, y)) / e / slope / 2 + 0.5), byte((blend(deep, x, y + e / 2) - blend(deep, x, y - e / 2)) / e / slope / 2 + 0.5), byte(blend(white, x, y))], ((Math.floor(f / columns) * h + j) * P + (f % columns) * w + i) * 4);
  }
  // The things are slow enough for every second frame.
  if (f % 2) cargo.forEach((c, n) => tracks[n].push(t < c.start ? null : [clean(c.x), clean(c.y), clean(at(Math.floor((c.x - x0) / D), Math.floor((c.y - y0) / D))), clean(c.yaw)]));
}
const out = process.argv[2];
mkdirSync(out, { recursive: true });
if (!only) {
  writeFileSync(`${out}/burst.vat.png`, png(pixels, P, rows * h, 4, 4));
  writeFileSync(`${out}/burst.tracks.json`, JSON.stringify(tracks));
}
await writeSwept(out, water);
let wet = 0;
for (let c = 0; c < W * H; c++) if (q[c * 3] > 0.005) wet += D * D;
console.log(`deepest ${most.toFixed(2)} m, ${wet.toFixed(0)} m² under water after ${seconds} s`);
