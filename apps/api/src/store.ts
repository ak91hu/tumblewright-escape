/** Sessions, rate limits and pairing codes. */
export interface KeyValue {
  get(key: string): Promise<{ value: string; version: number } | null>;
  /** With a version the entry is only written if nobody has changed it since it was read. Tells whether it was written. */
  set(key: string, value: string, ttlSec: number, version?: number): Promise<boolean>;
  /** Reads and deletes in one step, for single-use codes. */
  take(key: string): Promise<string | null>;
  incr(key: string, ttlSec: number): Promise<number>;
  /** Forgets what has expired. */
  sweep(): Promise<void>;
}

/** For development and tests. */
export function memoryStore(): KeyValue {
  const data = new Map<string, { value: string; version: number; expires: number }>();
  const live = (key: string) => {
    const e = data.get(key);
    if (e && e.expires > Date.now()) return e;
    data.delete(key);
  };
  return {
    async get(key) { const e = live(key); return e ? { value: e.value, version: e.version } : null; },
    async set(key, value, ttl, version) {
      const e = live(key);
      if (version !== undefined && e?.version !== version) return false;
      data.set(key, { value, version: (e?.version ?? 0) + 1, expires: Date.now() + ttl * 1000 });
      return true;
    },
    async take(key) { const v = live(key)?.value ?? null; data.delete(key); return v; },
    async incr(key, ttl) {
      const e = live(key) ?? { value: '0', version: 0, expires: Date.now() + ttl * 1000 };
      e.value = String(Number(e.value) + 1);
      data.set(key, e);
      return Number(e.value);
    },
    async sweep() { for (const key of data.keys()) live(key); },
  };
}

/** The part of the host's SQLite database that is used here. */
export interface Database { prepare(sql: string): Statement; batch(list: Statement[]): Promise<unknown> }
interface Statement { bind(...values: unknown[]): Statement; first<T>(): Promise<T | null>; run(): Promise<{ meta: { changes: number } }> }

export const createTables = (db: Database) => db.batch([
  db.prepare('create table if not exists kv (key text primary key, value text not null, version integer not null, expires integer not null) without rowid'),
  db.prepare('create table if not exists events (id integer primary key, at integer not null, player text not null, kind text not null, data text not null)'),
]);

export function databaseStore(db: Database): KeyValue {
  return {
    get: (key) => db.prepare('select value, version from kv where key = ?1 and expires > ?2').bind(key, Date.now()).first(),
    async set(key, value, ttl, version) {
      const expires = Date.now() + ttl * 1000;
      const statement = version === undefined
        ? db.prepare('insert into kv values (?1, ?2, 1, ?3) on conflict (key) do update set value = ?2, version = version + 1, expires = ?3').bind(key, value, expires)
        : db.prepare('update kv set value = ?2, version = version + 1, expires = ?3 where key = ?1 and version = ?4').bind(key, value, expires, version);
      return (await statement.run()).meta.changes > 0;
    },
    async take(key) {
      const row = await db.prepare('delete from kv where key = ?1 returning value, expires').bind(key).first<{ value: string; expires: number }>();
      return row && row.expires > Date.now() ? row.value : null;
    },
    async incr(key, ttl) {
      const now = Date.now();
      const row = await db.prepare(`insert into kv values (?1, '1', 1, ?2) on conflict (key) do update set
        value = case when expires > ?3 then value + 1 else 1 end, expires = case when expires > ?3 then expires else ?2 end returning value`).bind(key, now + ttl * 1000, now).first<{ value: string }>();
      return Number(row!.value);
    },
    async sweep() { await db.prepare('delete from kv where expires < ?1').bind(Date.now()).run(); },
  };
}

/** Results and the anonymised log; `player` is a one-way hash of the session id. */
export interface Archive {
  log(player: string, kind: string, data: unknown): Promise<void>;
}
export const databaseArchive = (db: Database): Archive => ({
  async log(player, kind, data) {
    try { await db.prepare('insert into events (at, player, kind, data) values (?1, ?2, ?3, ?4)').bind(Date.now(), player, kind, JSON.stringify(data)).run(); } catch (e) { console.error('log', e); }
  },
});
export const noArchive: Archive = { async log() {} };
