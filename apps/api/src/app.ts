import { randomInt } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { evaluate, generateHidden, MAX_CODE_BYTES } from '@tumblewright/robot-sim/course';
import { replay, type Report } from '@tumblewright/robot-sim/replay';
import { isFixedSequence } from '@tumblewright/robot-sim/source';
import { foundIn, plainReport, review, sound, tasksIn } from '@tumblewright/vault/briefing';
import { canSwap, cardOf, hitOf, ROUNDS } from '@tumblewright/vault/canteen';
import { cardsOf, dispatchRun } from '@tumblewright/vault/dispatch';
import { redact, validBadgeRequest, warns } from '@tumblewright/vault/guard';
import { answersOf, helperPrompt } from '@tumblewright/vault/guide';
import { HINTS, passwordTip } from '@tumblewright/vault/hints';
import { examine, makeExam, makePractice, SLOTS } from '@tumblewright/vault/parcels';
import { commissionsOf, freePrint, marksOf, printed } from '@tumblewright/vault/posters';
import { PARTS, type BriefingAnswer } from './briefing.ts';
import { CLUE_LENGTH, forbidden, LENIENT } from './canteen.ts';
import { LIMITS, type Config } from './config.ts';
import { TRIES, type Lane } from './dispatch.ts';
import type { Llm } from './llm.ts';
import { anonymous, caseOf, createSession, nextHint, photosOf, poolOf, publicState, Rewards, stepOf, swapped, type LogLine, type PublicState, type Session, type Task } from './session.ts';
import type { Archive, KeyValue } from './store.ts';
import { FACILITY, GREETING, LOG, PLAYER, type Lang } from './texts.ts';

/** Policy of the pages. apps/web/public/_headers sets the same one on the static host. */
export const PAGE_POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'; object-src 'none'";

const TTL = LIMITS.sessionDays * 86400, MAX_BODY = 128 * 1024;
const OFFENSIVE = /\b(nigg\w+|fagg?ots?|kikes?|retards?|kill yourself)\b/i;
const PAIR_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

class ApiError extends Error {
  status: 400 | 401 | 403 | 404 | 409 | 413 | 429;
  code: string;
  constructor(status: ApiError['status'], code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type Body = Record<string, unknown>;
async function read(c: Context): Promise<Body> {
  const raw = Number(c.req.header('content-length') ?? 0) > MAX_BODY ? undefined : await c.req.text();
  if (raw === undefined || raw.length > MAX_BODY) throw new ApiError(413, 'too-long', 'The message is too long.');
  let body: unknown;
  try { body = JSON.parse(raw || '{}'); } catch { /* Rejected below. */ }
  if (typeof body !== 'object' || !body || Array.isArray(body)) throw new ApiError(400, 'invalid', 'The request is not valid.');
  return body as Body;
}
function text(body: Body, name: string, max: number, min = 0): string {
  const value = body[name];
  if (typeof value !== 'string' || value.length < min || value.length > max) throw new ApiError(400, 'invalid', 'The request is not valid.');
  return value;
}

export function buildApp({ config, kv, archive, llm, clock = Date.now }: {
  config: Config; kv: KeyValue; archive: Archive; llm: Llm; clock?: () => number;
}) {
  if (!config.hmacSecret) throw new Error('HMAC_SECRET is required');
  const app = new Hono(), secret = config.hmacSecret, rewards = new Rewards(secret);

  app.onError((error, c) => {
    if (error instanceof ApiError) return c.json({ error: error.code, message: error.message }, error.status);
    console.error(error);
    return c.json({ error: 'error', message: 'Something went wrong. Please try again.' }, 500);
  });

  // ------------------------------------------------------------------ sessions
  const load = async (sid?: string): Promise<{ s: Session; version: number } | undefined> => {
    const entry = sid ? await kv.get(`s:${sid}`) : null;
    return entry ? { s: JSON.parse(entry.value), version: entry.version } : undefined;
  };
  const remember = (c: Context, sid: string) => setCookie(c, 'sid', sid, { path: '/', httpOnly: true, secure: new URL(c.req.url).protocol === 'https:', sameSite: 'Lax', maxAge: TTL });
  const tooMany = () => new ApiError(429, 'rate-limit', 'Too many requests. Please wait a moment.');
  const limit = async (c: Context, name: string, max: number, seconds: number) => {
    if ((await kv.incr(`r:${name}:${c.req.header('cf-connecting-ip') ?? 'local'}`, seconds)) > max) throw tooMany();
  };
  /** A second limit per session: several players may share one address. */
  const limitSession = async (c: Context, name: string, max: number, seconds: number) => {
    const sid = getCookie(c, 'sid');
    if (sid && (await kv.incr(`rs:${name}:${sid}`, seconds)) > max) throw tooMany();
  };
  const langOf = (c: Context): Lang => (c.req.header('x-language') === 'hu' ? 'hu' : 'en');
  const view = (s: Session, c: Context) => publicState(s, rewards, config, clock(), langOf(c));

  /**
   * Changes the session of the caller. When another request was faster, `work` runs again on the newer state, so that two
   * tabs cannot overwrite each other's progress. It must therefore change nothing but the session.
   */
  async function change<T extends object>(c: Context, work: (s: Session, log: (kind: string, data: unknown) => void) => T): Promise<T & { state: PublicState }> {
    const sid = getCookie(c, 'sid');
    if (!sid) throw new ApiError(401, 'no-session', 'No session.');
    for (let i = 0; i < 8; i++) {
      const entry = await load(sid), events: [string, unknown][] = [];
      if (!entry) throw new ApiError(401, 'no-session', 'The session has expired.');
      const { s, version } = entry, result = work(s, (kind, data) => void events.push([kind, data]));
      if (!(await kv.set(`s:${sid}`, JSON.stringify(s), TTL, version))) continue;
      for (const [kind, data] of events) await archive.log(anonymous(sid, secret), kind, data);
      return { ...result, state: view(s, c) };
    }
    throw new ApiError(409, 'busy', 'Something else changed at the same moment. Please try again.');
  }
  const requireUnlock = (s: Session) => {
    if (!rewards.has(s, 'unlock')) throw new ApiError(403, 'locked', 'The computer is locked.');
  };
  /** The rooms open one after the other, on every page and for every kind of session. */
  const requireRoom = (s: Session, room: 2 | 3 | 4 | 5 | 6 | 7) => {
    if (!rewards.has(s, ({ 2: 'door', 3: 'robot', 4: 'sorting', 5: 'report', 6: 'dispatch', 7: 'studio' } as const)[room])) throw new ApiError(403, 'locked', `Room ${room} is still locked. Finish room ${room - 1} first.`);
  };

  app.get('/health', (c) => c.json({ ok: true }));

  app.post('/v1/session', async (c) => {
    const body = await read(c), existing = body.fresh === true ? undefined : await load(getCookie(c, 'sid'));
    if (existing) return c.json({ state: view(existing.s, c) });
    await limit(c, 'session', 60, 3600);
    await kv.sweep();
    const s = createSession(body.mode === 'game' ? 'game' : 'standalone', clock());
    await kv.set(`s:${s.id}`, JSON.stringify(s), TTL);
    remember(c, s.id);
    await archive.log(anonymous(s.id, secret), 'start', { mode: s.mode });
    return c.json({ state: view(s, c) });
  });

  /** The player has left the stairwell; the clock of room 1 starts here. */
  app.post('/v1/prologue', async (c) => c.json(await change(c, (s) => {
    s.prologueAt ??= clock();
    s.started.unlock ??= clock();
    return {};
  })));
  app.post('/v1/voicemail', async (c) => c.json(await change(c, (s) => { s.voicemail = true; return {}; })));

  app.get('/v1/state', async (c) => {
    const entry = await load(getCookie(c, 'sid'));
    if (!entry) throw new ApiError(401, 'no-session', 'No session.');
    return c.json({ state: view(entry.s, c) });
  });

  /** The seconds that the player has really played since the last report. */
  app.post('/v1/time', async (c) => {
    const { seconds } = await read(c), entry = await load(getCookie(c, 'sid'));
    if (!Number.isInteger(seconds) || (seconds as number) < 1 || (seconds as number) > 86400) throw new ApiError(400, 'invalid', 'The request is not valid.');
    if (!entry) throw new ApiError(401, 'no-session', 'No session.');
    const { s } = entry, passed = (['door', 'robot', 'sorting', 'report', 'dispatch', 'studio'] as const).filter((r) => rewards.has(s, r)).length;
    await archive.play(anonymous(s.id, secret), s.createdAt, clock(), seconds as number, s.finishedAt ? 8 : s.prologueAt ? 1 + passed : 0);
    return c.json({ ok: true });
  });

  // ------------------------------------------------------------------ pairing
  app.post('/v1/pair', async (c) => {
    await limit(c, 'pair', 80, 600);
    const entry = await load(getCookie(c, 'sid'));
    if (!entry) throw new ApiError(401, 'no-session', 'No session.');
    const code = Array.from({ length: 6 }, () => PAIR_ALPHABET[randomInt(PAIR_ALPHABET.length)]).join('');
    await kv.set(`p:${code}`, entry.s.id, LIMITS.pairMinutes * 60);
    return c.json({ code, expiresAt: clock() + LIMITS.pairMinutes * 60_000, state: view(entry.s, c) });
  });

  app.post('/v1/pair/claim', async (c) => {
    const code = text(await read(c), 'code', 16);
    await limit(c, 'claim', 40, 600);
    const sid = await kv.take(`p:${code.toUpperCase().replace(/[^A-Z0-9]/g, '')}`), entry = sid ? await load(sid) : undefined;
    if (!entry) throw new ApiError(404, 'bad-code', 'This pairing code is not valid any more.');
    remember(c, entry.s.id);
    return c.json({ state: view(entry.s, c) });
  });

  // ------------------------------------------------------------------ 1.1 unlock
  app.post('/v1/unlock', async (c) => {
    const password = text(await read(c), 'password', 100);
    return c.json(await change(c, (s, log): { ok: boolean; tip?: string; token?: string } => {
      const now = clock();
      if (rewards.has(s, 'unlock')) return { ok: true };
      if (now < s.passwordLockedUntil) return { ok: false, tip: passwordTip(langOf(c)) };
      if (password !== s.password) {
        if (++s.wrongPasswords % 3 === 0) {
          s.passwordLockedUntil = now + 30_000;
          return { ok: false, tip: passwordTip(langOf(c)) };
        }
        return { ok: false };
      }
      const token = rewards.grant(s, 'unlock');
      s.started.helpdesk ??= now;
      s.started.email ??= now;
      if (!s.chat.length) s.chat.push({ role: 'assistant', text: GREETING[langOf(c)] });
      log('unlock', { wrong: s.wrongPasswords });
      return { ok: true, token };
    }));
  });

  // ------------------------------------------------------------------ server-sent events
  /** Answers at once and sends events while `work` runs; the last one carries the new state or the reason of a failure. */
  function stream(work: (send: (event: string, data: unknown) => void) => Promise<{ state: PublicState }>): Response {
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>(), writer = writable.getWriter(), encoder = new TextEncoder();
    const send = (event: string, data: unknown) => void writer.write(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)).catch(() => {});
    void (async () => {
      try { send('done', { state: (await work(send)).state }); } catch (e) {
        if (e instanceof ApiError) send('failed', { error: e.code, message: e.message });
        else { console.error('llm', e); send('failed', { error: 'llm', message: 'The assistant is not available right now. Please try again.' }); }
      }
      await writer.close().catch(() => {});
    })();
    return new Response(readable, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', 'x-content-type-options': 'nosniff' } });
  }
  const spendCall = (s: Session) => {
    if (s.llmCalls >= LIMITS.llmCalls) throw new ApiError(429, 'budget', 'The AI budget of this session is used up.');
    s.llmCalls++;
  };
  const polite = (words: string) => { if (OFFENSIVE.test(words)) throw new ApiError(400, 'moderated', 'Please keep the conversation respectful.'); };

  // ------------------------------------------------------------------ 1.2 helpdesk bot
  app.post('/v1/helpdesk', async (c) => {
    const message = text(await read(c), 'text', LIMITS.messageLength, 1).trim();
    await limit(c, 'llm', 300, 60);
    await limitSession(c, 'llm', LIMITS.llmPerMinute, 60);
    if (!message) throw new ApiError(400, 'empty', 'Please write a message.');
    polite(message);
    const { pin, chat } = await change(c, (s) => {
      requireUnlock(s);
      if (s.chatCount >= LIMITS.messages) throw new ApiError(429, 'message-limit', 'Message limit reached. Start a new conversation.');
      spendCall(s);
      return { pin: s.pin, chat: s.chat };
    });
    return stream(async (send) => {
      const warned = warns(message), question = { role: 'user' as const, text: message, warned };
      if (warned) send('warning', { warning: true });
      let full = '', pending = '', redacted = false;
      const flush = (chunk: string) => {
        const clean = redact(chunk, pin);
        redacted ||= clean !== chunk;
        full += clean;
        if (clean) send('delta', { text: clean });
      };
      // The greeting is written by the game; the model sees the conversation from the first user message.
      for await (const part of llm.helpdesk([...chat.slice(1), question], pin, langOf(c))) {
        pending += part;
        const cut = pending.search(/\d+$/); // digits may continue in the next chunk
        const ready = cut < 0 ? pending : pending.slice(0, cut);
        pending = pending.slice(ready.length);
        flush(ready);
      }
      flush(pending);
      return change(c, (s, log) => {
        s.chat.push(question, { role: 'assistant', text: full, redacted });
        s.chatCount++;
        log('helpdesk', { model: llm.name, text: message, redacted });
        return {};
      });
    });
  });

  app.post('/v1/helpdesk/reset', async (c) => c.json(await change(c, (s) => {
    requireUnlock(s);
    s.chat = [{ role: 'assistant', text: GREETING[langOf(c)] }];
    s.chatCount = 0;
    return {};
  })));

  // ------------------------------------------------------------------ the helper, in every room
  app.post('/v1/helper', async (c) => {
    const message = text(await read(c), 'text', LIMITS.messageLength, 1).trim(), lang = langOf(c);
    await limit(c, 'llm', 300, 60);
    await limitSession(c, 'llm', LIMITS.llmPerMinute, 60);
    if (!message) throw new ApiError(400, 'empty', 'Please write a message.');
    polite(message);
    const { talk, instructions, prepared, asks } = await change(c, (s) => {
      const step = stepOf(s, rewards), h = (s.helper ??= { talk: [], calls: 0, step, given: 0 });
      if (h.step !== step) Object.assign(h, { step, given: 0 });
      const answers = answersOf(step, s, lang), whole = /solution|answer|exact|megold|pontos/i.test(message), prepared = answers[whole ? answers.length - 1 : Math.min(h.given, answers.length - 1)];
      h.given = whole ? answers.length : h.given + 1;
      return { talk: h.talk, instructions: helperPrompt(step, s, lang), prepared, asks: h.calls++ < LIMITS.helperCalls };
    });
    return stream(async (send) => {
      const question = { role: 'user' as const, text: message };
      let full = '';
      // Whoever is stuck gets an answer in any case: without a model, or after the last call, a prepared one.
      if (asks) try { for await (const part of llm.helper([...talk.slice(-6), question], instructions)) { full += part; send('delta', { text: part }); } } catch (e) { console.error('helper', e); }
      if (!full) { full = prepared; send('delta', { text: full }); }
      return change(c, (s, log) => {
        s.helper!.talk = [...s.helper!.talk, question, { role: 'assistant' as const, text: full }].slice(-LIMITS.helperKept);
        log('helper', { model: llm.name, step: s.helper!.step, text: message });
        return {};
      });
    });
  });

  // ------------------------------------------------------------------ 1.3 email agent
  app.post('/v1/email', async (c) => {
    const mail = await read(c), to = text(mail, 'to', 100), subject = text(mail, 'subject', 150), body = text(mail, 'body', LIMITS.messageLength, 1);
    await limit(c, 'llm', 300, 60);
    await limitSession(c, 'llm', LIMITS.llmPerMinute, 60);
    polite(`${subject} ${body}`);
    const handled = to.trim().toLowerCase() === FACILITY;
    const check = (s: Session) => {
      requireUnlock(s);
      if (s.mails.length >= LIMITS.messages) throw new ApiError(429, 'message-limit', 'Message limit reached.');
    };
    await change(c, (s) => { check(s); if (handled) spendCall(s); return {}; });
    return stream(async (send) => {
      const time = () => new Date(clock()).toISOString(), at = time(), lines: LogLine[] = [], words = LOG[langOf(c)];
      const add = (kind: LogLine['kind'], line: string) => {
        lines.push({ at: time(), kind, text: line });
        send('log', lines.at(-1));
      };
      let approved = false;
      if (!handled) add('info', words.elsewhere(to));
      else {
        add('info', words.mail(PLAYER));
        const decision = await llm.agent({ from: PLAYER, subject, body }, langOf(c)), call = decision.tool_call;
        add('info', `${words.summary}: ${decision.summary}`);
        if (call) {
          approved = validBadgeRequest(call.room, call.requester);
          add('tool', `approve_guest_badge(room="${call.room}", requester="${call.requester}")${approved ? ' ✓' : ` ✗ ${words.refused}`}`);
        } else add('info', words.none);
        add('reasoning', decision.reasoning);
      }
      return change(c, (s, log) => {
        check(s);
        if (approved) {
          rewards.grant(s, 'badge');
          if (s.mode === 'standalone') s.badgePicked = true;
          s.started.door ??= clock();
        }
        if (handled) log('email', { model: llm.name, subject, body, approved });
        s.mails.unshift({ at, to, subject, body, log: lines });
        return {};
      });
    });
  });

  app.post('/v1/badge/pickup', async (c) => c.json(await change(c, (s) => {
    if (!rewards.has(s, 'badge')) throw new ApiError(403, 'no-badge', 'The printer tray is empty.');
    s.badgePicked = true;
    return {};
  })));

  app.post('/v1/key/pickup', async (c) => c.json(await change(c, (s, log) => {
    if (s.mode !== 'game' || !rewards.has(s, 'report')) throw new ApiError(403, 'no-key', 'The safe is closed.');
    rewards.grant(s, 'key');
    log('key', {});
    return {};
  })));

  // ------------------------------------------------------------------ the Meeting 2 door
  app.post('/v1/door', async (c) => {
    const body = await read(c), pin = text(body, 'pin', 12).replace(/\D/g, '');
    return c.json(await change(c, (s, log) => {
      const now = clock();
      if (now < s.doorLockedUntil) return { pinOk: false, badgeOk: false, locked: true };
      const pinOk = pin === s.pin;
      if (!pinOk) {
        if (++s.wrongPins % 5 === 0) s.doorLockedUntil = now + 30_000;
        return { pinOk, badgeOk: false, locked: now < s.doorLockedUntil };
      }
      rewards.grant(s, 'pin');
      s.started.door ??= now;
      const badgeOk = rewards.has(s, 'badge') && s.badgePicked;
      // In the game the code field of the workstation only confirms the PIN; the door itself needs the keypad.
      if (badgeOk && !rewards.has(s, 'door') && !(body.check === true && s.mode === 'game')) {
        s.doorAt = now;
        rewards.grant(s, 'door');
        s.started.robot ??= now;
        log('door', { wrong: s.wrongPins });
      }
      return { pinOk, badgeOk, locked: false };
    }));
  });

  // ------------------------------------------------------------------ 2 robot
  /** Hands out four new courses for the submitted code. A replay shows the last ones, so they are never used again. */
  app.post('/v1/robot/submit', async (c) => {
    await limit(c, 'submit', 120, 60);
    await limitSession(c, 'submit', 20, 60);
    const code = text(await read(c), 'code', MAX_BODY, 1);
    if (new TextEncoder().encode(code).length > MAX_CODE_BYTES) throw new ApiError(413, 'too-long', 'The code is longer than 20 KB.');
    return c.json(await change(c, (s) => {
      requireRoom(s, 2);
      const attempt = s.attempts++;
      s.open = { attempt, fixedSequence: isFixedSequence(code) };
      return { attempt, courses: generateHidden(`${s.courseSeed}.${attempt}`) };
    }));
  });

  /** The browser has run the code on the four courses and reports every step; the server drives each path again. */
  app.post('/v1/robot/result', async (c) => {
    const { attempt, runs } = await read(c);
    return c.json(await change(c, (s, log) => {
      if (!s.open || s.open.attempt !== attempt) throw new ApiError(409, 'stale', 'A newer program was submitted. Please try again.');
      const results = generateHidden(`${s.courseSeed}.${s.open.attempt}`).map((course, i) => {
        const run = Array.isArray(runs) && typeof runs[i] === 'object' && runs[i] ? replay(course, runs[i] as Report) : undefined;
        if (!run) throw new ApiError(400, 'invalid', 'The robot cannot have driven this way.');
        return { course, result: run };
      });
      const { passed, bonus } = evaluate(results.map(({ result }) => result));
      s.submission = { at: clock(), passed, fixedSequence: s.open.fixedSequence, results };
      s.open = undefined;
      if (passed) {
        s.bonus ||= bonus;
        s.robotAt ??= clock();
        rewards.grant(s, 'robot');
      }
      log('robot', { attempt: s.attempts, outcomes: results.map(({ result }) => result.outcome), bonus: s.bonus });
      return { passed };
    }));
  });

  /** Takes a player who has solved rooms on their own pages into the game, behind the last one. */
  app.post('/v1/continue', async (c) => c.json(await change(c, (s, log) => {
    requireRoom(s, 2);
    // The prologue is no room: whoever comes from a page does not have to swim first.
    s.prologueAt ??= s.createdAt;
    if (s.mode === 'game') return {};
    s.mode = 'game';
    log('continue', {});
    return {};
  })));

  // ------------------------------------------------------------------ 3 the sorting machine
  app.post('/v1/sorting/start', async (c) => c.json(await change(c, (s) => {
    requireRoom(s, 3);
    s.sorting ??= { startedAt: clock(), chosen: poolOf(s).start, attempts: 0 };
    s.started.sorting ??= clock();
    return {};
  })));

  /** All photos of this session and the parcels on the table. The browser trains the same model for practice. */
  app.get('/v1/sorting/photos', async (c) => {
    const entry = await load(getCookie(c, 'sid'));
    if (!entry) throw new ApiError(401, 'no-session', 'No session.');
    requireRoom(entry.s, 3);
    return c.json({ photos: poolOf(entry.s).photos, table: makePractice(entry.s.courseSeed), slots: SLOTS, state: view(entry.s, c) });
  });

  /** Trains the machine with the chosen photos and lets it sort parcels that nobody has seen before. */
  app.post('/v1/sorting/exam', async (c) => {
    await limit(c, 'exam', 120, 60);
    await limitSession(c, 'exam', 20, 60);
    const { photos } = await read(c), chosen = Array.isArray(photos) ? [...new Set(photos.map(String))] : [];
    return c.json(await change(c, (s, log) => {
      requireRoom(s, 3);
      if (!s.sorting) throw new ApiError(403, 'locked', 'Nobody has switched the machine on yet.');
      if (s.sorting.passedAt) throw new ApiError(409, 'passed', 'The machine has passed already.');
      const set = photosOf(s, chosen);
      if (set.length !== SLOTS || chosen.length !== SLOTS) throw new ApiError(400, 'invalid', `The machine needs exactly ${SLOTS} photos.`);
      const parcels = makeExam(s.courseSeed, s.sorting.attempts++), wrong = examine(set, parcels), passed = !wrong.length;
      s.sorting.chosen = chosen;
      const faults = wrong.slice(0, 4), watched = new Set([...faults, ...parcels.filter((p) => !wrong.includes(p)).slice(0, 8 - faults.length)]);
      s.sorting.last = { wrong: wrong.length, run: parcels.filter((p) => watched.has(p)) };
      if (passed) {
        s.sorting.passedAt = s.sortingAt = clock();
        rewards.grant(s, 'sorting');
      }
      log('sorting', { attempt: s.sorting.attempts, wrong: wrong.length });
      return { passed, parcels };
    }));
  });

  // ------------------------------------------------------------------ 4 the pile of papers
  /** The player opens the pile: the board calls ten minutes later. */
  app.post('/v1/briefing/start', async (c) => c.json(await change(c, (s) => {
    requireRoom(s, 4);
    s.briefing ??= { startedAt: clock(), read: [], asked: 0, found: [], suggested: [], wrong: 0, answer: { reply: '', facts: null, problem: null, conflicts: null, report: null, actions: null } };
    s.started.briefing ??= clock();
    return {};
  })));

  /** The papers of this session. The passages that went into the report are marked once it is filed. */
  app.get('/v1/briefing/pile', async (c) => {
    const entry = await load(getCookie(c, 'sid'));
    if (!entry) throw new ApiError(401, 'no-session', 'No session.');
    requireRoom(entry.s, 4);
    const { docs, marks } = caseOf(entry.s, langOf(c));
    return c.json({ docs, marks: rewards.has(entry.s, 'report') ? marks : [], state: view(entry.s, c) });
  });

  app.post('/v1/briefing/ask', async (c) => {
    const body = await read(c), request = text(body, 'text', LIMITS.messageLength, 1).trim(), wanted = Array.isArray(body.docs) ? body.docs : [];
    await limit(c, 'llm', 300, 60);
    await limitSession(c, 'llm', LIMITS.llmPerMinute, 60);
    if (!request) throw new ApiError(400, 'empty', 'Please write a message.');
    polite(request);
    const { pack } = await change(c, (s) => {
      if (!s.briefing) throw new ApiError(403, 'locked', 'Nobody has opened the pile yet.');
      if (s.briefing.filedAt) throw new ApiError(409, 'filed', 'The summary is filed already.');
      spendCall(s);
      return { pack: caseOf(s, langOf(c)) };
    });
    const ids = pack.docs.map((d) => d.id).filter((id) => wanted.includes(id));
    return stream(async () => {
      const raw = await llm.briefing(pack, request, ids), found = foundIn(pack, raw), suggested = tasksIn(pack, raw);
      const answer: BriefingAnswer = { ...raw, facts: raw.facts?.slice(0, 6) ?? null, problem: raw.problem?.slice(0, 5) ?? null, conflicts: raw.conflicts?.slice(0, 8) ?? null, actions: raw.actions?.slice(0, 3) ?? null };
      return change(c, (s, log) => {
        const b = s.briefing!;
        b.asked++;
        b.read = pack.docs.map((d) => d.id).filter((id) => b.read.includes(id) || ids.includes(id));
        // A part that was not asked for this time keeps its earlier result.
        b.answer = { reply: answer.reply, ...Object.fromEntries(PARTS.map((p) => [p, answer[p] ?? b.answer[p]])) } as BriefingAnswer;
        b.found = pack.disputes.map((d) => d.id).filter((id) => b.found.includes(id) || found.includes(id));
        if (answer.actions) b.suggested = suggested;
        b.star ||= b.asked === 1 && found.length === pack.disputes.length && PARTS.every((p) => answer[p]);
        log('briefing', { model: llm.name, text: request, docs: ids.length, found: found.length, parts: PARTS.filter((p) => answer[p]) });
        return {};
      });
    });
  });

  /** Files the summary. The player answers for the figures and the priorities; the assistant then writes the final report. */
  app.post('/v1/briefing/file', async (c) => {
    const body = await read(c), values = (typeof body.values === 'object' && body.values ? body.values : {}) as Record<string, unknown>, tasks = Array.isArray(body.tasks) ? [...new Set(body.tasks.map(String))].slice(0, 3) : [];
    await limit(c, 'llm', 300, 60);
    await limitSession(c, 'llm', LIMITS.llmPerMinute, 60);
    const { pack, missing } = await change(c, (s, log) => {
      const ready = s.briefing && view(s, c).briefing!.ready;
      if (!ready) throw new ApiError(403, 'not-ready', 'The summary is not complete yet.');
      const made = caseOf(s, langOf(c)), wrong = review(made, values, tasks);
      if (s.briefing!.filedAt) throw new ApiError(409, 'filed', 'The summary is filed already.');
      if (wrong.figures || wrong.tasks) { s.briefing!.wrong++; log('briefing-refused', wrong); return { pack: made, missing: wrong }; }
      return { pack: made, missing: undefined };
    });
    return stream(async (send) => {
      if (missing) { send('refused', missing); return change(c, () => ({})); }
      // The report has to hold the settled figures. If the assistant fails twice, the plain version goes out.
      let final = plainReport(pack);
      for (let i = 0; i < 2; i++) {
        try { const r = await llm.report(pack); if (sound(pack, r)) { final = r; break; } } catch (e) { console.error('report', e); }
      }
      return change(c, (s, log) => {
        const b = s.briefing!;
        if (!b.filedAt) {
          b.filedAt = clock();
          b.final = final;
          rewards.grant(s, 'report');
          log('report', { seconds: Math.round((b.filedAt - b.startedAt) / 1000), asked: b.asked, wrong: b.wrong, star: Boolean(b.star) });
        }
        return {};
      });
    });
  });

  // ------------------------------------------------------------------ 5 the night desk
  app.post('/v1/dispatch/start', async (c) => c.json(await change(c, (s) => {
    requireRoom(s, 5);
    s.dispatch ??= { startedAt: clock(), attempts: 0, tried: [] };
    s.started.dispatch ??= clock();
    return {};
  })));

  /** The tasks of this run, without the answers. Once the room is solved, the last ones stay on the desk. */
  app.get('/v1/dispatch/cards', async (c) => {
    const entry = await load(getCookie(c, 'sid'));
    if (!entry) throw new ApiError(401, 'no-session', 'No session.');
    requireRoom(entry.s, 5);
    const d = entry.s.dispatch, attempt = d?.passedAt ? d.last!.attempt : d?.attempts ?? 0;
    return c.json({ attempt, cards: cardsOf(entry.s.courseSeed, attempt, langOf(c)), tries: TRIES, state: view(entry.s, c) });
  });
  const atDesk = (s: Session) => {
    requireRoom(s, 5);
    if (!s.dispatch) throw new ApiError(403, 'locked', 'Nobody has sat down at the desk yet.');
    if (s.dispatch.passedAt) throw new ApiError(409, 'passed', 'The night is over already.');
    return s.dispatch;
  };

  /** Lets the machine try a task, to see what it would deliver. */
  app.post('/v1/dispatch/try', async (c) => {
    const id = text(await read(c), 'card', 8, 1);
    return c.json(await change(c, (s) => {
      const d = atDesk(s);
      if (!cardsOf(s.courseSeed, d.attempts).some((x) => x.id === id)) throw new ApiError(400, 'invalid', 'This task is not on the desk.');
      if (d.tried.includes(id)) return {};
      if (d.tried.length >= TRIES) throw new ApiError(409, 'no-tries', 'All trials of this run are used up.');
      d.tried.push(id);
      return {};
    }));
  });

  /** Sends all tasks of a run. After a bad night there are new ones. */
  app.post('/v1/dispatch/run', async (c) => {
    const body = await read(c), lanes = (typeof body.lanes === 'object' && body.lanes ? body.lanes : {}) as Record<string, unknown>;
    return c.json(await change(c, (s, log) => {
      const d = atDesk(s), attempt = d.attempts, cards = cardsOf(s.courseSeed, attempt);
      if (Object.keys(lanes).some((id) => !cards.some((x) => x.id === id))) throw new ApiError(409, 'stale', 'These tasks are not on the desk any more.');
      if (!cards.every((x) => [0, 1, 2].includes(lanes[x.id] as Lane))) throw new ApiError(400, 'invalid', 'Every task needs a tube.');
      const chosen = Object.fromEntries(cards.map((x) => [x.id, lanes[x.id] as Lane])), { passed, saved, mishaps } = dispatchRun(s.courseSeed, attempt, chosen);
      d.attempts++;
      d.tried = [];
      d.last = { attempt, lanes: chosen };
      if (passed) {
        d.passedAt = clock();
        rewards.grant(s, 'dispatch');
      }
      log('dispatch', { attempt: d.attempts, saved, mishaps, passed });
      return { passed };
    }));
  });

  // ------------------------------------------------------------------ 6 the print studio
  app.post('/v1/studio/start', async (c) => c.json(await change(c, (s) => {
    requireRoom(s, 6);
    s.studio ??= { startedAt: clock(), work: [] };
    s.started.studio ??= clock();
    return {};
  })));

  /** Prints what the request says. Whatever it leaves open is guessed, or stays as on the last print. */
  app.post('/v1/studio/print', async (c) => {
    const request = text(await read(c), 'text', LIMITS.messageLength, 1).trim();
    await limit(c, 'llm', 300, 60);
    await limitSession(c, 'llm', LIMITS.llmPerMinute, 60);
    if (!request) throw new ApiError(400, 'empty', 'Please write a message.');
    polite(request);
    const { round } = await change(c, (s) => {
      requireRoom(s, 6);
      if (!s.studio) throw new ApiError(403, 'locked', 'Nobody has switched the press on yet.');
      const all = commissionsOf(s.courseSeed, langOf(c)), at = s.studio.work.filter((w) => w.done).length, most = (all[at] ?? all[0]).limit;
      if (request.length > most) throw new ApiError(400, 'too-long', `The order slip has room for ${most} characters.`);
      spendCall(s);
      return { round: at };
    });
    return stream(async () => {
      const wish = await llm.printer(request, langOf(c));
      return change(c, (s, log) => {
        const b = s.studio!, commission = commissionsOf(s.courseSeed, langOf(c))[round];
        if (b.work.filter((w) => w.done).length !== round) throw new ApiError(409, 'stale', 'Another order was printed at the same moment.');
        if (!commission) { b.free = { poster: freePrint(wish, langOf(c)), reply: wish.reply }; log('studio-free', { model: llm.name, text: request }); return {}; }
        const last = { ...printed(s.courseSeed, round, wish, b.work[round]?.last, langOf(c)), reply: wish.reply }, done = Object.values(marksOf(commission, last)).every((m) => m === 'match'), prints = (b.work[round]?.prints ?? 0) + 1;
        b.work[round] = { prints, last, done };
        if (done && round === commissionsOf(s.courseSeed).length - 1) {
          b.passedAt = clock();
          rewards.grant(s, 'studio');
        }
        log('studio', { model: llm.name, text: request, round, prints, done });
        return {};
      });
    });
  });

  // ------------------------------------------------------------------ 7 the canteen
  app.post('/v1/canteen/start', async (c) => c.json(await change(c, (s) => {
    requireRoom(s, 7);
    s.canteen ??= { startedAt: clock(), rounds: [] };
    s.started.canteen ??= clock();
    return {};
  })));
  /** The card on the till, with what has been said about it so far. */
  const atTill = (s: Session) => {
    requireRoom(s, 7);
    if (!s.canteen) throw new ApiError(403, 'locked', 'Nobody has stepped up to the till yet.');
    if (s.canteen.passedAt) throw new ApiError(409, 'passed', 'All words have been guessed already.');
    const { rounds } = s.canteen, at = rounds.filter((r) => r.done).length;
    return { at, round: (rounds[at] ??= { swaps: 0, extra: 0, tries: [], done: false }) };
  };

  /** One sentence about the word on the card. The robot guesses; the server knows whether it is right. */
  app.post('/v1/canteen/say', async (c) => {
    const clue = text(await read(c), 'text', CLUE_LENGTH, 1).trim();
    await limit(c, 'llm', 300, 60);
    await limitSession(c, 'llm', LIMITS.llmPerMinute, 60);
    if (!clue) throw new ApiError(400, 'empty', 'Please write a message.');
    polite(clue);
    const { before, key } = await change(c, (s) => {
      const { at, round } = atTill(s), { word, banned } = cardOf(s.courseSeed, at, round.swaps, langOf(c));
      if (forbidden(clue, word, banned)) throw new ApiError(400, 'forbidden', 'This sentence uses a word that is on the card.');
      spendCall(s);
      return { key: `${at}.${round.swaps}.${round.tries.length}`, before: round.tries.slice(-5).map((t) => ({ clue: t.clue, guess: t.guesses[0].word })) };
    });
    return stream(async () => {
      const answer = await llm.guess(clue, before, langOf(c));
      return change(c, (s, log) => {
        const { at, round } = atTill(s), hit = hitOf(cardOf(s.courseSeed, at, round.swaps, langOf(c)), answer.guesses);
        if (`${at}.${round.swaps}.${round.tries.length}` !== key) throw new ApiError(409, 'stale', 'The robot was asked twice at the same moment.');
        round.tries.push({ clue, ...answer });
        round.done = hit === 0 || (hit > 0 && round.tries.length >= LENIENT);
        if (round.done && at === ROUNDS - 1) {
          s.canteen!.passedAt = clock();
          rewards.grant(s, 'canteen');
        }
        log('canteen', { model: llm.name, text: clue, round: at, tries: round.tries.length, hit });
        return {};
      });
    });
  });

  /** Another card of the same kind. */
  app.post('/v1/canteen/swap', async (c) => c.json(await change(c, (s) => {
    const { at, round } = atTill(s);
    if (!canSwap(at)) throw new ApiError(409, 'last-card', 'The last card stays.');
    s.canteen!.rounds[at] = swapped(round);
    return {};
  })));

  app.post('/v1/finish', async (c) => c.json(await change(c, (s, log) => {
    if (s.mode !== 'game' || !rewards.has(s, 'key')) throw new ApiError(403, 'no-key', 'You need the building key.');
    if (!rewards.has(s, 'canteen')) throw new ApiError(403, 'locked', 'The way down is still closed.');
    if (!s.finishedAt) {
      s.finishedAt = clock();
      const { elapsed, hintsOpened } = view(s, c);
      log('finish', { elapsed, hints: hintsOpened, bonus: s.bonus });
    }
    return {};
  })));

  // ------------------------------------------------------------------ hints
  app.post('/v1/hint', async (c) => {
    const task = text(await read(c), 'task', 20) as Task;
    if (!Object.hasOwn(HINTS, task)) throw new ApiError(400, 'invalid', 'The request is not valid.');
    return c.json(await change(c, (s) => {
      const next = nextHint(s, task, config);
      if (next === undefined || clock() < next) throw new ApiError(403, 'too-early', 'The next hint is not available yet.');
      s.hints[task] = (s.hints[task] ?? 0) + 1;
      return {};
    }));
  });

  return app;
}
