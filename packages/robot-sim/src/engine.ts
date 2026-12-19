import { newQuickJSWASMModuleFromVariant, type QuickJSWASMModule } from 'quickjs-emscripten-core';
import variant from '@jitl/quickjs-singlefile-mjs-release-sync';
import {
  blockedSet, DELTA, GOAL, HEADINGS, inside, key, MAX_API_CALLS, MAX_CODE_BYTES, MAX_STEPS, shortestPath, START,
  type Course, type Heading,
} from './course.ts';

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

const FILE = 'algorithm.js';
const MAX_LOGS = 50;

/** Robot API as seen by the player's code. Failures are thrown from JS so that stack traces carry line numbers. */
const PRELUDE = `(() => {
  const host = globalThis.__host;
  delete globalThis.__host;
  const call = (op, arg) => {
    const r = JSON.parse(host(op, arg));
    if (r && r.fail) throw new Error(r.fail);
    return r;
  };
  const api = {
    forward() { call('forward'); }, turnLeft() { call('left'); }, turnRight() { call('right'); },
    sense: () => call('sense'), scan: () => call('scan'), position: () => call('position'),
    heading: () => call('heading'), atGoal: () => call('atGoal'), log(m) { call('log', String(m)); },
  };
  for (const name in api) Object.defineProperty(globalThis, name, { value: api[name], writable: true, configurable: true });
  let s = 12345;
  Math.random = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  delete globalThis.Date;
  globalThis.console = { log: (...a) => api.log(a.map(v => typeof v === 'object' ? JSON.stringify(v) : String(v)).join(' ')) };
})()`;

let module: Promise<QuickJSWASMModule> | undefined;
const load = () => (module ??= newQuickJSWASMModuleFromVariant(variant));

export async function run(code: string, course: Course, timeoutMs = 2000): Promise<RunResult> {
  const blocked = blockedSet(course);
  const optimal = shortestPath(blocked);
  const steps: Step[] = [];
  let x: number = START.x, y: number = START.y, dir = 0, moves = 0, calls = 0, logs = 0;
  let ended: { outcome: Outcome; message: string } | undefined;
  const finish = (outcome: Outcome, message: string, extra: Partial<RunResult> = {}): RunResult =>
    ({ outcome, message, steps, moves, optimal, ...extra });

  if (new TextEncoder().encode(code).length > MAX_CODE_BYTES) return finish('error', 'The code is longer than 20 KB.');

  const free = (cx: number, cy: number) => inside(cx, cy) && !blocked.has(key(cx, cy));
  const side = (turn: number): [number, number] => {
    const [dx, dy] = DELTA[HEADINGS[(dir + turn) % 4]];
    return [x + dx, y + dy];
  };
  const stop = (outcome: Outcome, message: string) => {
    ended = { outcome, message };
    return { fail: message };
  };
  const api = (op: string, arg: string): unknown => {
    if (ended) return { fail: ended.message };
    if (++calls > MAX_API_CALLS) return stop('limit', 'Limit reached: 10,000 API calls.');
    switch (op) {
      case 'forward': {
        const [nx, ny] = side(0);
        if (!free(nx, ny)) {
          steps.push({ op: 'collision', x: nx, y: ny });
          return stop('collision', inside(nx, ny) ? `Collision at cell (${nx},${ny})` : 'The robot left the course');
        }
        if (moves >= MAX_STEPS) return stop('limit', 'Limit reached: 300 steps.');
        x = nx; y = ny; moves++;
        steps.push({ op: 'forward', x, y });
        return null;
      }
      case 'left': dir = (dir + 3) % 4; steps.push({ op: 'left', heading: HEADINGS[dir] }); return null;
      case 'right': dir = (dir + 1) % 4; steps.push({ op: 'right', heading: HEADINGS[dir] }); return null;
      case 'sense': return { front: !free(...side(0)), left: !free(...side(3)), right: !free(...side(1)) };
      case 'scan':
        return [1, 0, -1].map((dy) => [-1, 0, 1].map((dx) => {
          const cx = x + dx, cy = y + dy;
          if (!inside(cx, cy)) return 'out';
          if (cx === GOAL.x && cy === GOAL.y) return 'goal';
          return blocked.has(key(cx, cy)) ? 'wall' : 'free';
        }));
      case 'position': return { x, y };
      case 'heading': return HEADINGS[dir];
      case 'atGoal': return x === GOAL.x && y === GOAL.y;
      default:
        if (logs++ < MAX_LOGS) steps.push({ op: 'log', msg: arg.slice(0, 200) });
        return null;
    }
  };

  const runtime = (await load()).newRuntime();
  runtime.setMemoryLimit(64 * 1024 * 1024);
  runtime.setMaxStackSize(512 * 1024);
  const vm = runtime.newContext();
  try {
    vm.newFunction('host', (op, arg) => vm.newString(JSON.stringify(api(vm.getString(op), arg ? vm.getString(arg) : '')) ?? 'null'))
      .consume((fn) => vm.setProp(vm.global, '__host', fn));
    vm.unwrapResult(vm.evalCode(PRELUDE, 'robot-api.js')).dispose();

    const deadline = Date.now() + timeoutMs;
    let timedOut = false;
    runtime.setInterruptHandler(() => (timedOut ||= Date.now() > deadline));
    const result = vm.evalCode(code, FILE);
    let error: { name?: string; message?: string; stack?: string } | undefined;
    if (result.error) {
      const dumped = vm.dump(result.error);
      error = typeof dumped === 'object' && dumped ? dumped : { message: String(dumped) };
      result.error.dispose();
    } else result.value.dispose();

    const line = Number(error?.stack?.match(/algorithm\.js:(\d+)/)?.[1]) || undefined;
    if (timedOut) return finish('limit', 'Time limit reached (2 s). Is there an endless loop?');
    if (ended) return finish(ended.outcome, ended.message, { line, cell: ended.outcome === 'collision' ? cellOf(steps) : undefined });
    if (error) return finish('error', `${error.name ?? 'Error'}: ${error.message}`, { line });
    if (x === GOAL.x && y === GOAL.y) return finish('goal', 'Goal reached');
    return finish('not-at-goal', `The code ended at cell (${x},${y}), before the goal.`, { cell: { x, y } });
  } finally {
    vm.dispose();
    runtime.dispose();
  }
}

function cellOf(steps: Step[]) {
  const last = steps.at(-1);
  return last?.op === 'collision' ? { x: last.x, y: last.y } : undefined;
}
