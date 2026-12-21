export const WIDTH = 10;
export const HEIGHT = 7;
export const START = { x: 0, y: 0 } as const;
export const GOAL = { x: 9, y: 6 } as const;
export const MAX_STEPS = 300;
/** The bonus star allows routes of up to this many times the shortest one. */
export const MAX_DETOUR = 1.5;
export const MAX_API_CALLS = 10_000;
export const MAX_CODE_BYTES = 20 * 1024;

export type Cell = [number, number];
export type ObstacleKind = 'carton' | 'stack' | 'chair' | 'plant' | 'flipchart' | 'bin' | 'drum';
export interface Obstacle { x: number; y: number; kind: ObstacleKind }
export interface Course { id: string; obstacles: Obstacle[] }
export type Heading = 'N' | 'E' | 'S' | 'W';

export type Step =
  | { op: 'forward'; x: number; y: number }
  | { op: 'left' | 'right'; heading: Heading }
  | { op: 'log'; msg: string }
  | { op: 'collision'; x: number; y: number };

export type Outcome = 'goal' | 'collision' | 'not-at-goal' | 'error' | 'limit';

export interface RunResult {
  outcome: Outcome;
  steps: Step[];
  moves: number;
  optimal: number;
  message: string;
  line?: number;
  cell?: { x: number; y: number };
}

/** Judges the runs on the hidden courses. The bonus star is extra and does not decide. */
export function evaluate(results: RunResult[]) {
  const reached = results.filter((r) => r.outcome === 'goal').length, detour = Math.max(...results.map((r) => r.moves / r.optimal)), passed = reached === results.length;
  return { passed, reached, courses: results.length, collisions: results.filter((r) => r.outcome === 'collision').length, steps: Math.max(...results.map((r) => r.moves)), detour, bonus: passed && detour <= MAX_DETOUR };
}

export const HEADINGS: Heading[] = ['N', 'E', 'S', 'W'];
export const DELTA: Record<Heading, Cell> = { N: [0, 1], E: [1, 0], S: [0, -1], W: [-1, 0] };

const PREVIEW_CARTONS: Cell[] = [[2, 0], [2, 1], [2, 2], [4, 4], [4, 5], [4, 6], [6, 1], [6, 3], [8, 4], [8, 5], [0, 3]];

/** The visible course; matches the layout of the reference render (scene_meeting.py). */
export const PREVIEW: Course = {
  id: 'preview',
  obstacles: [
    ...PREVIEW_CARTONS.map(([x, y]): Obstacle => ({ x, y, kind: 'carton' })),
    { x: 6, y: 2, kind: 'stack' },
    { x: 3, y: 5, kind: 'plant' },
    { x: 7, y: 0, kind: 'flipchart' },
    { x: 5, y: 6, kind: 'bin' },
    { x: 7, y: 5, kind: 'drum' },
    { x: 5, y: 2, kind: 'chair' },
    { x: 1, y: 5, kind: 'chair' },
  ],
};

export const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT;
export const key = (x: number, y: number) => y * WIDTH + x;
export const blockedSet = (...courses: Course[]) =>
  new Set(courses.flatMap((c) => c.obstacles.map((o) => key(o.x, o.y))));

/** Length of the shortest start-goal path, or -1 when there is none. */
export function shortestPath(blocked: Set<number>): number {
  const start = key(START.x, START.y);
  if (blocked.has(start)) return -1;
  const dist = new Map([[start, 0]]);
  const queue: Cell[] = [[START.x, START.y]];
  for (const [x, y] of queue) {
    const d = dist.get(key(x, y))!;
    if (x === GOAL.x && y === GOAL.y) return d;
    for (const h of HEADINGS) {
      const nx = x + DELTA[h][0], ny = y + DELTA[h][1], k = key(nx, ny);
      if (inside(nx, ny) && !blocked.has(k) && !dist.has(k)) {
        dist.set(k, d + 1);
        queue.push([nx, ny]);
      }
    }
  }
  return -1;
}

export function rng(seed: string): () => number {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Four solvable courses. They share one barrier column, but each has its single gap in a different row, so no
 * fixed sequence of moves can be collision-free on two of them. The preview's optimal paths are blocked on all four.
 */
export function generateHidden(seed: string): Course[] {
  const rand = rng(seed);
  const pick = (n: number) => Math.floor(rand() * n);
  const column = 3 + pick(4);
  const gaps = [0, 1, 2, 3, 4, 5, 6].sort(() => rand() - 0.5).slice(0, 4);
  const preview = blockedSet(PREVIEW);
  const optimum = shortestPath(preview);
  return gaps.map((gap, i) => {
    for (;;) {
      const cells = new Map<number, Obstacle>();
      const add = (x: number, y: number, kind: ObstacleKind) => cells.set(key(x, y), { x, y, kind });
      for (let y = 0; y < HEIGHT; y++) if (y !== gap) add(column, y, rand() < 0.15 ? 'stack' : 'carton');
      const extras: ObstacleKind[] = ['chair', 'chair', 'plant', 'flipchart', 'bin', 'drum', 'carton', 'carton', 'carton', 'carton'];
      for (const kind of extras) {
        const x = pick(WIDTH), y = pick(HEIGHT);
        const reserved = (x <= 1 && y <= 1) || (x >= 8 && y >= 5) || Math.abs(x - column) <= 1;
        if (!reserved && !cells.has(key(x, y))) add(x, y, kind);
      }
      const course: Course = { id: `hidden-${i + 1}`, obstacles: [...cells.values()] };
      const blocked = blockedSet(course);
      const union = shortestPath(new Set([...blocked, ...preview]));
      if (shortestPath(blocked) > 0 && (union < 0 || union > optimum)) return course;
    }
  });
}

export function asciiMap(course: Course): string {
  const blocked = blockedSet(course);
  const rows: string[] = [];
  for (let y = HEIGHT - 1; y >= 0; y--) {
    let row = `y=${y}  `;
    for (let x = 0; x < WIDTH; x++)
      row += x === START.x && y === START.y ? 'S ' : x === GOAL.x && y === GOAL.y ? 'G ' : blocked.has(key(x, y)) ? '# ' : '. ';
    rows.push(row.trimEnd());
  }
  rows.push('     ' + Array.from({ length: WIDTH }, (_, x) => x).join(' ') + '  (x)');
  return rows.join('\n');
}
