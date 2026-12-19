import { buildApp } from './app.ts';
import { config } from './config.ts';
import { createLlm } from './llm.ts';
import { memoryStore, noArchive, postgresArchive, redisStore } from './store.ts';

const llm = await createLlm(config);
const app = await buildApp({
  config, llm,
  kv: config.kvUrl ? redisStore(config.kvUrl) : memoryStore(),
  archive: config.databaseUrl ? await postgresArchive(config.databaseUrl) : noArchive,
});
await app.listen({ port: config.port, host: config.production ? '0.0.0.0' : '127.0.0.1' });
console.log(`API on port ${config.port}, AI opponent: ${llm.name}`);
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => void app.close().then(() => process.exit(0)));
