/** Helpers of the tests: a server in memory, with a clock that the test moves. */
import { DatabaseSync } from 'node:sqlite';
import type { Course } from '@tumblewright/robot-sim/course';
import { report, run } from '@tumblewright/robot-sim';
import { buildApp } from './app.ts';
import { makeConfig } from './config.ts';
import { createLlm, type Llm } from './llm.ts';
import { memoryStore, noArchive, type Archive, type Database, type KeyValue } from './store.ts';
import type { Lang } from './texts.ts';

export const config = makeConfig({ HMAC_SECRET: 'test' }), llm = await createLlm(config);

export async function setup(mode = 'game', opponent: Llm = llm, kv: KeyValue = memoryStore(), lang: Lang = 'en', archive: Archive = noArchive) {
  let now = 1_800_000_000_000;
  const app = buildApp({ config, kv, archive, llm: opponent, clock: () => now });
  const cookies: Record<string, string> = {};
  const call = async (method: 'GET' | 'POST', url: string, payload: object = {}, language?: Lang) => {
    const r = await app.request(`/v1${url}`, { method, headers: { 'content-type': 'application/json', cookie: `sid=${cookies.sid ?? ''}`, 'x-language': language ?? lang }, ...(method === 'POST' && { body: JSON.stringify(payload) }) });
    for (const c of r.headers.getSetCookie()) cookies.sid = c.split(';')[0].slice(4);
    const text = await r.text();
    return { status: r.status, body: r.headers.get('content-type') === 'text/event-stream' ? JSON.parse(text.trim().split('\n\n').at(-1)!.split('\ndata: ')[1]) : JSON.parse(text), text };
  };
  /** What the robot page does: gets the courses, runs the code on them and reports the runs. */
  const submit = async (code: string) => {
    const { attempt, courses } = (await call('POST', '/robot/submit', { code })).body as { attempt: number; courses: Course[] };
    return call('POST', '/robot/result', { attempt, runs: await Promise.all(courses.map(async (course) => report(await run(code, course, 200)))) });
  };
  const { state } = (await call('POST', '/session', { mode })).body;
  return { call, submit, cookies, state, kv, lang, advance: (ms: number) => { now += ms; } };
}

/** The host's database interface on top of the SQLite of Node.js. */
export function sqlite(): Database {
  const db = new DatabaseSync(':memory:');
  const prepare = (sql: string) => {
    let values: never[] = [];
    const s = {
      bind: (...v: unknown[]) => { values = v as never[]; return s; },
      first: async <T,>() => (db.prepare(sql).get(...values) as T | undefined) ?? null,
      run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...values).changes) } }),
    };
    return s;
  };
  return { prepare, batch: (list) => Promise.all(list.map((s) => s.run())) };
}
