import type { Solid } from '@tumblewright/scene';

const CELL = 0.15, X0 = -19, Y0 = -22, W = 254, H = 345, BODY = 0.26;

/**
 * Finds the way over the office floor. `solids` are the colliders that block the way now; places are [x, y] in Blender
 * axes, and `floor` is the height of the storey. The target may lie on a desk or a wall: the way ends at the nearest free spot. Undefined when there is none.
 */
export function route(solids: Solid[], from: [number, number], to: [number, number], floor = 0): [number, number][] | undefined {
  const walls = solids.filter((s) => !s.pitch && s.center[1] + s.half[1] > floor + 0.3 && s.center[1] - s.half[1] < floor + 1.6);
  const cost = new Float32Array(W * H).fill(1), at = (c: number): [number, number] => [X0 + (c % W) * CELL, Y0 + Math.floor(c / W) * CELL];
  for (const s of walls) {
    const cos = Math.cos(s.yaw), sin = Math.sin(s.yaw), reach = Math.hypot(s.half[0], s.half[2]) + BODY + 0.35, cx = s.center[0], cy = -s.center[2];
    for (let j = Math.max(0, Math.floor((cy - reach - Y0) / CELL)); j <= Math.min(H - 1, Math.ceil((cy + reach - Y0) / CELL)); j++) for (let i = Math.max(0, Math.floor((cx - reach - X0) / CELL)); i <= Math.min(W - 1, Math.ceil((cx + reach - X0) / CELL)); i++) {
      const dx = X0 + i * CELL - cx, dy = Y0 + j * CELL - cy, gap = Math.hypot(Math.max(0, Math.abs(dx * cos + dy * sin) - s.half[0]), Math.max(0, Math.abs(dy * cos - dx * sin) - s.half[2]));
      // Walking close to the furniture costs more, so the way keeps to the middle of the aisles.
      if (gap < BODY) cost[j * W + i] = Infinity; else if (gap < BODY + 0.35) cost[j * W + i] = Math.max(cost[j * W + i], 3 - ((gap - BODY) / 0.35) * 2);
    }
  }
  /** The nearest cell that a person can stand on, or of those that can be reached. */
  const nearest = ([x, y]: [number, number], near: number, values: Float32Array) => {
    let best = -1, d = near;
    for (let c = 0; c < values.length; c++) if (values[c] < Infinity) { const [a, b] = at(c), q = Math.hypot(a - x, b - y); if (q < d) { d = q; best = c; } }
    return best;
  };
  const start = nearest(from, 0.8, cost);
  if (start < 0) return undefined;
  const length = new Float32Array(W * H).fill(Infinity), before = new Int32Array(W * H).fill(-1), buckets: number[][] = [[start]];
  length[start] = 0;
  for (let b = 0; b < buckets.length; b++) for (const c of buckets[b] ?? []) {
    if (Math.floor(length[c] * 2) < b) continue;
    const i = c % W, j = Math.floor(c / W);
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      const n = c + y * W + x;
      if ((!x && !y) || i + x < 0 || i + x >= W || j + y < 0 || j + y >= H || cost[n] === Infinity || (x && y && (cost[c + x] === Infinity || cost[c + y * W] === Infinity))) continue;
      const l = length[c] + cost[n] * (x && y ? 1.414 : 1);
      if (l < length[n]) { length[n] = l; before[n] = c; (buckets[Math.floor(l * 2)] ??= []).push(n); }
    }
  }
  const goal = nearest(to, 1.8, length);
  if (goal < 0) return undefined;
  if (goal === start) return [at(goal)];
  const cells: number[] = [];
  for (let c = goal; c >= 0; c = before[c]) cells.unshift(c);
  // Straight lines where nothing is in between.
  const clear = (a: number, b: number) => { const [ax, ay] = [a % W, Math.floor(a / W)], [bx, by] = [b % W, Math.floor(b / W)], n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2; for (let k = 1; k < n; k++) if (cost[Math.round(ay + ((by - ay) * k) / n) * W + Math.round(ax + ((bx - ax) * k) / n)] > 1.8) return false; return true; };
  const out: [number, number][] = [];
  for (let i = 0; i < cells.length - 1;) { let k = cells.length - 1; while (k > i + 1 && !clear(cells[i], cells[k])) k--; i = k; out.push(at(cells[i])); }
  return out;
}
