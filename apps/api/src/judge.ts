import { Worker } from 'node:worker_threads';
import { blockedSet, shortestPath, type Course, type RunResult } from '@tumblewright/robot-sim';

const entry = new URL(import.meta.url.endsWith('.ts') ? './worker.ts' : './worker.js', import.meta.url);
const MAX_PARALLEL = 4;
let active = 0;
const waiting: (() => void)[] = [];

/** Runs the code on every course in a separate thread, which is terminated when it exceeds its limits. */
export async function judge(code: string, courses: Course[]): Promise<RunResult[]> {
  while (active >= MAX_PARALLEL) await new Promise<void>((r) => waiting.push(r));
  active++;
  const results = courses.map((c): RunResult => ({
    outcome: 'limit', steps: [], moves: 0, optimal: shortestPath(blockedSet(c)), message: 'The run was stopped because it exceeded its limits.',
  }));
  try {
    await new Promise<void>((resolve) => {
      const worker = new Worker(entry, { workerData: { code, courses }, env: {}, resourceLimits: { maxOldGenerationSizeMb: 256 } });
      const timer = setTimeout(() => void worker.terminate(), courses.length * 2500 + 3000);
      worker.on('message', ({ index, result }) => { results[index] = result; });
      worker.on('error', (e) => console.error('judge', e));
      worker.on('exit', () => { clearTimeout(timer); resolve(); });
    });
  } finally {
    active--;
    waiting.shift()?.();
  }
  return results;
}
