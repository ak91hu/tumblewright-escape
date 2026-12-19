import { Redis } from 'ioredis';
import pg from 'pg';

/** Sessions, rate limits and pairing codes. */
export interface KeyValue {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSec: number): Promise<void>;
  /** Reads and deletes in one step, for single-use codes. */
  take(key: string): Promise<string | null>;
  incr(key: string, ttlSec: number): Promise<number>;
}

export function memoryStore(): KeyValue {
  const data = new Map<string, { value: string; expires: number }>();
  const live = (key: string) => {
    const e = data.get(key);
    if (e && e.expires > Date.now()) return e;
    data.delete(key);
  };
  setInterval(() => { for (const k of data.keys()) live(k); }, 60_000).unref();
  return {
    async get(key) { return live(key)?.value ?? null; },
    async set(key, value, ttl) { data.set(key, { value, expires: Date.now() + ttl * 1000 }); },
    async take(key) { const v = live(key)?.value ?? null; data.delete(key); return v; },
    async incr(key, ttl) {
      const e = live(key) ?? { value: '0', expires: Date.now() + ttl * 1000 };
      e.value = String(Number(e.value) + 1);
      data.set(key, e);
      return Number(e.value);
    },
  };
}

export function redisStore(url: string): KeyValue {
  const redis = new Redis(url);
  redis.on('error', (e) => console.error('kv', e.message));
  return {
    get: (key) => redis.get(key),
    async set(key, value, ttl) { await redis.set(key, value, 'EX', ttl); },
    take: (key) => redis.getdel(key),
    async incr(key, ttl) {
      const n = await redis.incr(key);
      if (n === 1) await redis.expire(key, ttl);
      return n;
    },
  };
}

/** Results and the anonymised log; `player` is a one-way hash of the session id. */
export interface Archive {
  log(player: string, kind: string, data: unknown): void;
}

export async function postgresArchive(url: string): Promise<Archive> {
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  await pool.query(`create table if not exists events (
    id bigserial primary key, at timestamptz not null default now(),
    player text not null, kind text not null, data jsonb not null)`);
  return {
    log(player, kind, data) {
      pool.query('insert into events (player, kind, data) values ($1, $2, $3)', [player, kind, JSON.stringify(data)])
        .catch((e) => console.error('db', e.message));
    },
  };
}

export const noArchive: Archive = { log() {} };
