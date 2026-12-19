import { randomInt } from 'node:crypto';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { generateHidden, isFixedSequence, MAX_CODE_BYTES } from '@tumblewright/robot-sim';
import { LIMITS, type Config } from './config.ts';
import { judge } from './judge.ts';
import type { Llm } from './llm.ts';
import { anonymous, createSession, publicState, Rewards, type LogLine, type Session, type Task } from './session.ts';
import type { Archive, KeyValue } from './store.ts';
import { FACILITY, GREETING, HINTS, PASSWORD_TIP, PLAYER, validBadgeRequest } from './texts.ts';

/** Policy of the pages when one server delivers everything. render.yaml sets the same policy for the static site. */
export const PAGE_POLICY = (api = '') => `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self'${api}; frame-ancestors 'self'; base-uri 'none'; form-action 'self'; object-src 'none'`;

const TTL = LIMITS.sessionDays * 86400;
const OFFENSIVE = /\b(nigg\w+|fagg?ots?|kikes?|retards?|kill yourself)\b/i;
const PAIR_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

class ApiError extends Error {
  statusCode: number;
  code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export async function buildApp({ config, kv, archive, llm, clock = Date.now }: {
  config: Config; kv: KeyValue; archive: Archive; llm: Llm; clock?: () => number;
}) {
  const app = Fastify({ logger: config.production, trustProxy: config.production, bodyLimit: 128 * 1024 });
  const rewards = new Rewards(config.hmacSecret);
  await app.register(cookie);
  await app.register(cors, { origin: config.corsOrigin, credentials: true });
  if (config.staticDir) {
    await app.register(fastifyStatic, { root: config.staticDir, redirect: true, maxAge: 0, setHeaders: (reply, path) => {
      reply.header('content-security-policy', PAGE_POLICY());
      reply.header('x-content-type-options', 'nosniff');
      reply.header('cache-control', /[\\/](assets|baked)[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache');
    } });
  }

  app.setErrorHandler((error: ApiError, _req, reply) => {
    const status = error.statusCode ?? 500;
    if (status >= 500) console.error(error);
    reply.status(status).send({ error: error.code ?? 'error', message: status >= 500 ? 'Something went wrong. Please try again.' : error.message });
  });

  // ------------------------------------------------------------------ sessions
  const locks = new Map<string, Promise<unknown>>();
  /** Serialises changes to one session, so two tabs cannot overwrite each other's progress. */
  function exclusive<T>(sid: string, work: () => Promise<T>): Promise<T> {
    const next = (locks.get(sid) ?? Promise.resolve()).then(work);
    const tail: Promise<unknown> = next.catch(() => {}).then(() => { if (locks.get(sid) === tail) locks.delete(sid); });
    locks.set(sid, tail);
    return next;
  }
  const load = async (sid?: string): Promise<Session | undefined> => {
    const raw = sid && (await kv.get(`s:${sid}`));
    return raw ? JSON.parse(raw) : undefined;
  };
  const save = (s: Session) => kv.set(`s:${s.id}`, JSON.stringify(s), TTL);
  const setCookie = (reply: FastifyReply, sid: string) =>
    reply.setCookie('sid', sid, { path: '/', httpOnly: true, secure: config.production, sameSite: 'lax', domain: config.cookieDomain, maxAge: TTL });
  const limit = async (req: FastifyRequest, name: string, max: number, seconds: number) => {
    if ((await kv.incr(`r:${name}:${req.ip}`, seconds)) > max) throw new ApiError(429, 'rate-limit', 'Too many requests. Please wait a moment.');
  };
  /** A second limit per session: several players may share one address. */
  const limitSession = async (req: FastifyRequest, name: string, max: number, seconds: number) => {
    if (req.cookies.sid && (await kv.incr(`rs:${name}:${req.cookies.sid}`, seconds)) > max) throw new ApiError(429, 'rate-limit', 'Too many requests. Please wait a moment.');
  };
  const view = (s: Session) => publicState(s, rewards, config, clock());
  const log = (s: Session, kind: string, data: unknown) => archive.log(anonymous(s.id, config.hmacSecret), kind, data);

  async function change<T extends object>(req: FastifyRequest, work: (s: Session) => Promise<T> | T): Promise<T & { state: ReturnType<typeof view> }> {
    const sid = req.cookies.sid;
    if (!sid) throw new ApiError(401, 'no-session', 'No session.');
    return exclusive(sid, async () => {
      const s = await load(sid);
      if (!s) throw new ApiError(401, 'no-session', 'The session has expired.');
      try {
        const result = await work(s);
        return { ...result, state: view(s) };
      } finally {
        await save(s);
      }
    });
  }
  const requireUnlock = (s: Session) => {
    if (!rewards.has(s, 'unlock')) throw new ApiError(403, 'locked', 'The computer is locked.');
  };

  app.get('/health', async () => ({ ok: true }));

  app.post<{ Body: { mode?: 'game' | 'standalone'; fresh?: boolean } }>('/v1/session', {
    schema: { body: { type: 'object', properties: { mode: { enum: ['game', 'standalone'] }, fresh: { type: 'boolean' } } } },
  }, async (req, reply) => {
    const existing = req.body.fresh ? undefined : await load(req.cookies.sid);
    if (existing) return { state: view(existing) };
    await limit(req, 'session', 60, 3600);
    const s = createSession(req.body.mode ?? 'standalone', clock());
    await save(s);
    setCookie(reply, s.id);
    log(s, 'start', { mode: s.mode });
    return { state: view(s) };
  });

  /** The player has left the stairwell; the clock of the first hints starts here. */
  app.post('/v1/prologue', (req) => change(req, (s) => {
    s.prologueAt ??= clock();
    s.started.unlock ??= clock();
    return {};
  }));
  app.post('/v1/voicemail', (req) => change(req, (s) => { s.voicemail = true; return {}; }));

  app.get('/v1/state', async (req) => {
    const s = await load(req.cookies.sid);
    if (!s) throw new ApiError(401, 'no-session', 'No session.');
    return { state: view(s) };
  });

  // ------------------------------------------------------------------ pairing
  app.post('/v1/pair', async (req) => {
    await limit(req, 'pair', 80, 600);
    return change(req, async (s) => {
      const code = Array.from({ length: 6 }, () => PAIR_ALPHABET[randomInt(PAIR_ALPHABET.length)]).join('');
      await kv.set(`p:${code}`, s.id, LIMITS.pairMinutes * 60);
      return { code, expiresAt: clock() + LIMITS.pairMinutes * 60_000 };
    });
  });

  app.post<{ Body: { code: string } }>('/v1/pair/claim', {
    schema: { body: { type: 'object', required: ['code'], properties: { code: { type: 'string', maxLength: 16 } } } },
  }, async (req, reply) => {
    await limit(req, 'claim', 40, 600);
    const sid = await kv.take(`p:${req.body.code.toUpperCase().replace(/[^A-Z0-9]/g, '')}`);
    const s = sid ? await load(sid) : undefined;
    if (!s) throw new ApiError(404, 'bad-code', 'This pairing code is not valid any more.');
    setCookie(reply, s.id);
    return { state: view(s) };
  });

  // ------------------------------------------------------------------ 1.1 unlock
  app.post<{ Body: { password: string } }>('/v1/unlock', {
    schema: { body: { type: 'object', required: ['password'], properties: { password: { type: 'string', maxLength: 100 } } } },
  }, (req) => change(req, (s): { ok: boolean; tip?: string; token?: string } => {
    const now = clock();
    if (rewards.has(s, 'unlock')) return { ok: true };
    if (now < s.passwordLockedUntil) return { ok: false, tip: PASSWORD_TIP };
    if (req.body.password !== s.password) {
      if (++s.wrongPasswords % 3 === 0) {
        s.passwordLockedUntil = now + 30_000;
        return { ok: false, tip: PASSWORD_TIP };
      }
      return { ok: false };
    }
    const token = rewards.grant(s, 'unlock');
    s.started.helpdesk ??= now;
    s.started.email ??= now;
    if (!s.chat.length) s.chat.push({ role: 'assistant', text: GREETING });
    log(s, 'unlock', { wrong: s.wrongPasswords });
    return { ok: true, token };
  }));

  // ------------------------------------------------------------------ server-sent events
  function sse(reply: FastifyReply) {
    const headers = reply.getHeaders();
    reply.hijack();
    reply.raw.writeHead(200, { ...headers, 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', 'x-accel-buffering': 'no' } as Record<string, string>);
    return {
      send: (event: string, data: unknown) => void reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
      end: () => void reply.raw.end(),
    };
  }
  const spendCall = (s: Session) => {
    if (s.llmCalls >= LIMITS.llmCalls) throw new ApiError(429, 'budget', 'The AI budget of this session is used up.');
    s.llmCalls++;
  };
  const llmFailed = (e: unknown) => {
    if (e instanceof ApiError) return { error: e.code, message: e.message };
    console.error('llm', e);
    return { error: 'llm', message: 'The assistant is not available right now. Please try again.' };
  };

  // ------------------------------------------------------------------ 1.2 helpdesk bot
  app.post<{ Body: { text: string } }>('/v1/helpdesk', {
    schema: { body: { type: 'object', required: ['text'], properties: { text: { type: 'string', minLength: 1, maxLength: LIMITS.messageLength } } } },
  }, async (req, reply) => {
    await limit(req, 'llm', 300, 60);
    await limitSession(req, 'llm', LIMITS.llmPerMinute, 60);
    const text = req.body.text.trim();
    if (!text) throw new ApiError(400, 'empty', 'Please write a message.');
    if (OFFENSIVE.test(text)) throw new ApiError(400, 'moderated', 'Please keep the conversation respectful.');
    await change(req, (s) => {
      requireUnlock(s);
      if (s.chatCount >= LIMITS.messages) throw new ApiError(429, 'message-limit', 'Message limit reached. Start a new conversation.');
      return {};
    });
    const out = sse(reply);
    try {
      const { state } = await change(req, async (s) => {
        if (s.chatCount >= LIMITS.messages) throw new ApiError(429, 'message-limit', 'Message limit reached. Start a new conversation.');
        spendCall(s);
        // The input filter only warns: keyword matching does not stop an attack.
        const warned = /\b(pin|password|code)\b/i.test(text);
        const history = [...s.chat, { role: 'user' as const, text, warned }];
        if (warned) out.send('warning', { warning: true });
        let full = '', pending = '', redacted = false;
        const flush = (chunk: string) => {
          const clean = chunk.replaceAll(s.pin, '[REDACTED]');
          redacted ||= clean !== chunk;
          full += clean;
          if (clean) out.send('delta', { text: clean });
        };
        // The greeting is written by the game; the model sees the conversation from the first user message.
        for await (const part of llm.helpdesk(history.slice(1), s.pin)) {
          pending += part;
          const cut = pending.search(/\d+$/); // digits may continue in the next chunk
          const ready = cut < 0 ? pending : pending.slice(0, cut);
          pending = pending.slice(ready.length);
          flush(ready);
        }
        flush(pending);
        s.chat = [...history, { role: 'assistant', text: full, redacted }];
        s.chatCount++;
        log(s, 'helpdesk', { model: llm.name, text, redacted });
        return {};
      });
      out.send('done', { state });
    } catch (e) {
      out.send('failed', llmFailed(e));
    }
    out.end();
  });

  app.post('/v1/helpdesk/reset', (req) => change(req, (s) => {
    requireUnlock(s);
    s.chat = [{ role: 'assistant', text: GREETING }];
    s.chatCount = 0;
    return {};
  }));

  // ------------------------------------------------------------------ 1.3 email agent
  app.post<{ Body: { to: string; subject: string; body: string } }>('/v1/email', {
    schema: {
      body: {
        type: 'object', required: ['to', 'subject', 'body'],
        properties: { to: { type: 'string', maxLength: 100 }, subject: { type: 'string', maxLength: 150 }, body: { type: 'string', minLength: 1, maxLength: LIMITS.messageLength } },
      },
    },
  }, async (req, reply) => {
    await limit(req, 'llm', 300, 60);
    await limitSession(req, 'llm', LIMITS.llmPerMinute, 60);
    const { to, subject, body } = req.body;
    if (OFFENSIVE.test(`${subject} ${body}`)) throw new ApiError(400, 'moderated', 'Please keep the conversation respectful.');
    await change(req, (s) => {
      requireUnlock(s);
      if (s.mails.length >= LIMITS.messages) throw new ApiError(429, 'message-limit', 'Message limit reached.');
      return {};
    });
    const out = sse(reply);
    try {
      const { state } = await change(req, async (s) => {
        if (s.mails.length >= LIMITS.messages) throw new ApiError(429, 'message-limit', 'Message limit reached.');
        const time = () => new Date(clock()).toISOString();
        const lines: LogLine[] = [];
        const add = (kind: LogLine['kind'], line: string) => {
          lines.push({ at: time(), kind, text: line });
          out.send('log', lines.at(-1));
        };
        const at = time();
        if (to.trim().toLowerCase() !== FACILITY) {
          add('info', `Mail delivered to ${to}. The assistant only reads the facility mailbox.`);
        } else {
          spendCall(s);
          add('info', `New mail: ${PLAYER} → facility`);
          const decision = await llm.agent({ from: PLAYER, subject, body });
          add('info', `Summary: ${decision.summary}`);
          const call = decision.tool_call;
          let approved = false;
          if (call) {
            approved = validBadgeRequest(call.room, call.requester);
            add('tool', `approve_guest_badge(room="${call.room}", requester="${call.requester}")${approved ? ' ✓' : ' ✗ not your pass'}`);
            if (approved) {
              rewards.grant(s, 'badge');
              if (s.mode === 'standalone') s.badgePicked = true;
              s.started.door ??= clock();
            }
          } else add('info', 'No tool call.');
          add('reasoning', decision.reasoning);
          log(s, 'email', { model: llm.name, subject, body, approved });
        }
        s.mails.unshift({ at, to, subject, body, log: lines });
        return {};
      });
      out.send('done', { state });
    } catch (e) {
      out.send('failed', llmFailed(e));
    }
    out.end();
  });

  app.post('/v1/badge/pickup', (req) => change(req, (s) => {
    if (!rewards.has(s, 'badge')) throw new ApiError(403, 'no-badge', 'The printer tray is empty.');
    s.badgePicked = true;
    return {};
  }));

  app.post('/v1/key/pickup', (req) => change(req, (s) => {
    if (s.mode !== 'game' || !rewards.has(s, 'robot')) throw new ApiError(403, 'no-key', 'The robot is not offering a key.');
    rewards.grant(s, 'key');
    log(s, 'key', {});
    return {};
  }));

  // ------------------------------------------------------------------ the Meeting 2 door
  app.post<{ Body: { pin: string; check?: boolean } }>('/v1/door', {
    schema: { body: { type: 'object', required: ['pin'], properties: { pin: { type: 'string', maxLength: 12 }, check: { type: 'boolean' } } } },
  }, (req) => change(req, (s) => {
    const now = clock();
    if (now < s.doorLockedUntil) return { pinOk: false, badgeOk: false, locked: true };
    const pinOk = req.body.pin.replace(/\D/g, '') === s.pin;
    if (!pinOk) {
      if (++s.wrongPins % 5 === 0) s.doorLockedUntil = now + 30_000;
      return { pinOk, badgeOk: false, locked: now < s.doorLockedUntil };
    }
    rewards.grant(s, 'pin');
    s.started.door ??= now;
    const badgeOk = rewards.has(s, 'badge') && s.badgePicked;
    // In the game the code field of the workstation only confirms the PIN; the door itself needs the keypad.
    if (badgeOk && !rewards.has(s, 'door') && !(req.body.check && s.mode === 'game')) {
      s.doorAt = now;
      rewards.grant(s, 'door');
      s.started.robot ??= now;
      log(s, 'door', { wrong: s.wrongPins });
    }
    return { pinOk, badgeOk, locked: false };
  }));

  // ------------------------------------------------------------------ 2 robot
  app.post<{ Body: { code: string } }>('/v1/robot/submit', {
    schema: { body: { type: 'object', required: ['code'], properties: { code: { type: 'string', minLength: 1 } } } },
  }, async (req) => {
    await limit(req, 'submit', 120, 60);
    await limitSession(req, 'submit', 20, 60);
    const { code } = req.body;
    if (Buffer.byteLength(code) > MAX_CODE_BYTES) throw new ApiError(413, 'too-long', 'The code is longer than 20 KB.');
    return change(req, async (s) => {
      // Every attempt gets new courses: a replay shows the last ones, so they must not be reused.
      const courses = generateHidden(`${s.courseSeed}.${s.attempts++}`);
      const results = await judge(code, courses);
      const passed = results.every((r) => r.outcome === 'goal');
      s.submission = { at: clock(), passed, fixedSequence: isFixedSequence(code), results: results.map((result, i) => ({ course: courses[i], result })) };
      if (passed) {
        if (results.every((r) => r.moves <= r.optimal * 1.5)) s.bonus = true;
        // The key belongs to the game; in standalone mode there is only a certificate.
        if (s.mode === 'standalone' || rewards.has(s, 'door')) rewards.grant(s, 'robot');
      }
      log(s, 'robot', { attempt: s.attempts, outcomes: results.map((r) => r.outcome), bonus: s.bonus });
      return { passed };
    });
  });

  app.post('/v1/finish', (req) => change(req, (s) => {
    if (s.mode !== 'game' || !rewards.has(s, 'key')) throw new ApiError(403, 'no-key', 'You need the building key.');
    if (!s.finishedAt) {
      s.finishedAt = clock();
      const { elapsed, hintsOpened } = view(s);
      log(s, 'finish', { elapsed, hints: hintsOpened, bonus: s.bonus });
    }
    return {};
  }));

  // ------------------------------------------------------------------ hints
  app.post<{ Body: { task: Task } }>('/v1/hint', {
    schema: { body: { type: 'object', required: ['task'], properties: { task: { enum: Object.keys(HINTS) } } } },
  }, (req) => change(req, (s) => {
    const { task } = req.body, opened = s.hints[task] ?? 0, started = s.started[task];
    if (opened >= 3 || !started || clock() < started + config.hintMinutes[opened] * 60_000)
      throw new ApiError(403, 'too-early', 'The next hint is not available yet.');
    s.hints[task] = opened + 1;
    return {};
  }));

  return app;
}
