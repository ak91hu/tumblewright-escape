import { parentPort, workerData } from 'node:worker_threads';
import { run, type Course } from '@tumblewright/robot-sim';

const { code, courses } = workerData as { code: string; courses: Course[] };
for (const [index, course] of courses.entries()) parentPort!.postMessage({ index, result: await run(code, course) });
