import { randomBytes } from 'node:crypto';

const env = process.env;
const production = env.NODE_ENV === 'production' || Boolean(env.RENDER);
if (production && !env.HMAC_SECRET) throw new Error('HMAC_SECRET is required in production');

export const config = {
  production,
  port: Number(env.PORT ?? 8787),
  hmacSecret: env.HMAC_SECRET ?? randomBytes(32).toString('hex'),
  corsOrigin: env.CORS_ORIGIN?.split(',') ?? [],
  cookieDomain: env.COOKIE_DOMAIN,
  llmUrl: env.LLM_URL ?? 'https://opencode.ai/inference/openai/v1',
  llmKey: env.LLM_API_KEY,
  llmModel: env.LLM_MODEL,
  kvUrl: env.KV_URL,
  databaseUrl: env.DATABASE_URL,
  staticDir: env.STATIC_DIR,
  hintMinutes: (env.HINT_MINUTES ?? '3,6,9').split(',').map(Number),
};
export type Config = typeof config;

export const LIMITS = { messages: 40, messageLength: 1000, llmCalls: 120, llmPerMinute: 20, pairMinutes: 10, sessionDays: 7, hintPenaltySec: 120 };
