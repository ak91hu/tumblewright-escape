import { run, type Course } from '@tumblewright/robot-sim';

onmessage = async ({ data }: MessageEvent<{ code: string; course: Course }>) => postMessage(await run(data.code, data.course));
