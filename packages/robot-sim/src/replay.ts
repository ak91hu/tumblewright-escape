import { blockedSet, DELTA, GOAL, HEADINGS, inside, key, MAX_API_CALLS, MAX_STEPS, shortestPath, START, type Course, type Outcome, type RunResult, type Step } from './course.ts';

/** What a browser reports about one run: F forward, L and R turns, X a collision. */
export interface Report { path: string; outcome: Outcome; message: string; line?: number }
const LETTERS = { forward: 'F', left: 'L', right: 'R', collision: 'X', log: '' }, SHAPE = new RegExp(`^[FLR]{0,${MAX_API_CALLS}}X?$`), OUTCOMES: Outcome[] = ['goal', 'collision', 'not-at-goal', 'error', 'limit'], KEEP = 2000;

export const report = ({ steps, outcome, message, line }: RunResult): Report => ({ path: steps.map((s) => LETTERS[s.op]).join(''), outcome, message, line });

/** Drives the reported path again on the course. Undefined when the robot cannot have done what the report says. */
export function replay(course: Course, { path, outcome, message, line }: Report): RunResult | undefined {
  if (typeof path !== 'string' || !SHAPE.test(path) || !OUTCOMES.includes(outcome) || typeof message !== 'string') return;
  const blocked = blockedSet(course), steps: Step[] = [], optimal = shortestPath(blocked);
  let x: number = START.x, y: number = START.y, dir = 0, moves = 0, cell: { x: number; y: number } | undefined;
  for (const letter of path) {
    if (letter === 'L' || letter === 'R') {
      dir = (dir + (letter === 'L' ? 3 : 1)) % 4;
      steps.push({ op: letter === 'L' ? 'left' : 'right', heading: HEADINGS[dir] });
      continue;
    }
    const [dx, dy] = DELTA[HEADINGS[dir]], nx = x + dx, ny = y + dy, free = inside(nx, ny) && !blocked.has(key(nx, ny));
    if (free !== (letter === 'F')) return;
    if (!free) { cell = { x: nx, y: ny }; steps.push({ op: 'collision', x: nx, y: ny }); break; }
    if (++moves > MAX_STEPS) return;
    x = nx; y = ny;
    steps.push({ op: 'forward', x, y });
  }
  // A program can catch the error of a collision and run into a limit afterwards, so a crash does not decide alone.
  if ((outcome === 'collision' && !cell) || (outcome === 'goal' && (cell || x !== GOAL.x || y !== GOAL.y))) return;
  cell = outcome === 'collision' ? cell : outcome === 'not-at-goal' ? { x, y } : undefined;
  return { outcome, message: message.slice(0, 300), steps: steps.slice(0, KEEP), moves, optimal, ...(Number.isInteger(line) && { line }), ...(cell && { cell }) };
}
