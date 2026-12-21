// Entry point of the hosted API. It answers /v1/* and /health next to the static pages, see _routes.json.
import { buildApp } from './app.ts';
import { makeConfig } from './config.ts';
import { createLlm } from './llm.ts';
import { createTables, databaseArchive, databaseStore, type Database } from './store.ts';

interface Env extends Record<string, unknown> { DB: Database; ASSETS: { fetch(request: Request): Promise<Response> } }

async function start(env: Env) {
  const config = makeConfig(env);
  await createTables(env.DB);
  return buildApp({ config, llm: await createLlm(config), kv: databaseStore(env.DB), archive: databaseArchive(env.DB) });
}
let app: ReturnType<typeof start> | undefined;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!/^\/(v1\/|health$)/.test(new URL(request.url).pathname)) return env.ASSETS.fetch(request);
    app ??= start(env);
    // A failed start must not stay: the next request tries again.
    try { return await (await app).fetch(request, env); } catch (e) { app = undefined; throw e; }
  },
};
