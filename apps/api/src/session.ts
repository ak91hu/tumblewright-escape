import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { Parcel, Photo } from '@tumblewright/classifier';
import type { Course, RunResult } from '@tumblewright/robot-sim/course';
import { choicesOf, makeCase, nextSteps, tasksOf } from '@tumblewright/vault/briefing';
import { canSwap, cardOf, hitOf, lessonOf as canteenLesson, ROUNDS } from '@tumblewright/vault/canteen';
import { dispatchRun, draftOf, lessonOf as deskLesson, needed } from '@tumblewright/vault/dispatch';
import { factOf, FACTS } from '@tumblewright/vault/facts';
import { createPassword } from '@tumblewright/vault/guard';
import { HINTS, hintsOf } from '@tumblewright/vault/hints';
import { makePool } from '@tumblewright/vault/parcels';
import { commissionsOf, inLanguage, lessonOf as studioLesson, marksOf } from '@tumblewright/vault/posters';
import type { BriefingAnswer, FinalReport } from './briefing.ts';
import { CLUE_LENGTH, LENIENT, type Try } from './canteen.ts';
import { LIMITS, type Config } from './config.ts';
import type { Lane } from './dispatch.ts';
import type { Feature, Poster } from './posters.ts';
import { GREETING, type Lang } from './texts.ts';

export type Task = 'unlock' | 'helpdesk' | 'email' | 'door' | 'robot' | 'sorting' | 'briefing' | 'dispatch' | 'studio' | 'canteen';
/** Where the player stands in the story, for the one who helps. */
export type Step = Task | 'prologue' | 'pickup' | 'key' | 'lobby' | 'done';
/** Each room needs the reward of the one before: door opens room 2, robot room 3, sorting room 4, the report room 5 and, in the game, the key; dispatch opens room 6, studio room 7, and canteen the lobby. */
export type Reward = 'unlock' | 'pin' | 'badge' | 'door' | 'robot' | 'sorting' | 'report' | 'key' | 'dispatch' | 'studio' | 'canteen';
export interface ChatMessage { role: 'user' | 'assistant'; text: string; redacted?: boolean; warned?: boolean }
export interface LogLine { at: string; kind: 'info' | 'tool' | 'reasoning'; text: string }
export interface SentMail { at: string; to: string; subject: string; body: string; log: LogLine[] }
export interface CourseResult { course: Course; result: RunResult }
export interface Submission { at: number; results: CourseResult[]; fixedSequence: boolean; passed: boolean }

/** Room 3. The photos follow from the seed of the session, so only the choice of the player is stored. */
export interface Sorting {
  startedAt: number;
  /** The photos in the machine. */
  chosen: string[];
  attempts: number;
  /** How many parcels of the last exam took the wrong chute, and some of them in their order: the player watches these. */
  last?: { wrong: number; run: Parcel[] };
  passedAt?: number;
}

/** Room 4. The papers follow from the seed of the session, so they are not stored. */
export interface Briefing {
  startedAt: number;
  /** Documents that the assistant has read so far. */
  read: string[];
  asked: number;
  answer: BriefingAnswer;
  /** Contradictions that the assistant has found, and the tasks that it puts first. */
  found: string[];
  suggested: string[];
  wrong: number;
  filedAt?: number;
  /** All five results came from one request. */
  star?: boolean;
  final?: FinalReport;
}

/** Room 5. The tasks follow from the seed and the number of runs, so only the decisions are stored. */
export interface Dispatch {
  startedAt: number;
  attempts: number;
  /** Tasks of this run whose draft the player has looked at. */
  tried: string[];
  last?: { attempt: number; lanes: Record<string, Lane> };
  passedAt?: number;
}
export interface Print { poster: Poster; said: Feature[]; reply: string }
/** Room 6. The posters to be described follow from the seed. */
export interface Studio {
  startedAt: number;
  /** One entry per commission that was begun. */
  work: { prints: number; last: Print; done: boolean }[];
  /** The poster of the player's own. */
  free?: { poster: Poster; reply: string };
  passedAt?: number;
}
/** Room 7. The cards follow from the seed and the number of swaps. */
export interface Canteen {
  startedAt: number;
  /** One entry per card that was begun. `extra` counts the costly tries on cards that were given back. */
  rounds: { swaps: number; extra: number; tries: Try[]; done: boolean }[];
  passedAt?: number;
}

export interface Session {
  id: string;
  mode: 'game' | 'standalone';
  createdAt: number;
  password: string;
  pin: string;
  courseSeed: string;
  attempts: number;
  /** The courses of this attempt are with the browser, which has not reported its runs yet. */
  open?: { attempt: number; fixedSequence: boolean };
  rewards: Partial<Record<Reward, string>>;
  badgePicked: boolean;
  wrongPasswords: number;
  wrongPins: number;
  passwordLockedUntil: number;
  doorLockedUntil: number;
  chat: ChatMessage[];
  chatCount: number;
  mails: SentMail[];
  llmCalls: number;
  hints: Partial<Record<Task, number>>;
  started: Partial<Record<Task, number>>;
  submission?: Submission;
  bonus: boolean;
  sorting?: Sorting;
  briefing?: Briefing;
  dispatch?: Dispatch;
  studio?: Studio;
  canteen?: Canteen;
  /** Checkpoints of the story; they also split the total time into chapters. */
  prologueAt?: number;
  doorAt?: number;
  robotAt?: number;
  sortingAt?: number;
  voicemail?: boolean;
  /** The talk with the helper, and how many of the prepared answers it has given at this step. */
  helper?: { talk: ChatMessage[]; calls: number; step: Step; given: number };
  finishedAt?: number;
}

export function createSession(mode: Session['mode'], now: number): Session {
  return {
    id: randomBytes(24).toString('base64url'), mode, createdAt: now, pin: FACTS[randomInt(FACTS.length)].pin,
    password: createPassword(),
    courseSeed: randomBytes(16).toString('hex'), attempts: 0, rewards: {}, badgePicked: false,
    wrongPasswords: 0, wrongPins: 0, passwordLockedUntil: 0, doorLockedUntil: 0,
    chat: [], chatCount: 0, mails: [], llmCalls: 0, hints: {},
    started: mode === 'game' ? {} : { unlock: now }, bonus: false,
  };
}

export class Rewards {
  readonly #secret: string;
  constructor(secret: string) { this.#secret = secret; }
  #sign(sid: string, reward: Reward) {
    return createHmac('sha256', this.#secret).update(`${sid}.${reward}`).digest('base64url');
  }
  grant(s: Session, reward: Reward) { return (s.rewards[reward] ??= this.#sign(s.id, reward)); }
  has(s: Session, reward: Reward) {
    const token = s.rewards[reward];
    if (!token) return false;
    const a = Buffer.from(token), b = Buffer.from(this.#sign(s.id, reward));
    return a.length === b.length && timingSafeEqual(a, b);
  }
}

export const anonymous = (sid: string, secret: string) =>
  createHmac('sha256', secret).update(`log.${sid}`).digest('hex').slice(0, 16);

/** The specification shows a rank but does not define it; see QUESTIONS.md, number 12. */
export const rank = (seconds: number, hints: number) => (seconds <= 4200 && !hints ? 'S' : seconds <= 4800 ? 'A' : seconds <= 6000 ? 'B' : 'C');

/** When the next hint of a task may be opened: at any time, only for the robot one after the other. */
export function nextHint(s: Session, task: Task, config: Config): number | undefined {
  const n = s.hints[task] ?? 0, started = s.started[task];
  return started && n < HINTS[task].length ? started + (task === 'robot' ? config.hintMinutes[n] * 60_000 : 0) : undefined;
}

export const poolOf = (s: Session) => makePool(s.courseSeed);
export const photosOf = (s: Session, ids: string[]): Photo[] => { const { photos } = poolOf(s); return ids.flatMap((id) => photos.find((p) => p.id === id) ?? []); };
/** An exam that the machine fails holds up the parcels for a minute. */
const sortingPenalty = (b?: Sorting) => (b ? (b.attempts - (b.passedAt ? 1 : 0)) * 60 : 0);
const sortingState = (s: Session) => { const { chosen, ...rest } = s.sorting!; return { ...rest, photos: photosOf(s, chosen) }; };

export const caseOf = (s: Session, lang: Lang) => makeCase(s.courseSeed, lang);
export const deadline = (b: Briefing) => b.startedAt + LIMITS.briefingMinutes * 60_000;
/** A summary that does not hold costs the board a minute, and a late one costs five. */
const briefingPenalty = (b?: Briefing) => (b ? b.wrong * 60 + (b.filedAt && b.filedAt > deadline(b) ? 300 : 0) : 0);
function briefingState(s: Session, lang: Lang) {
  const b = s.briefing!, { answer } = b, c = caseOf(s, lang), found = choicesOf(c, b.found);
  const parts = { facts: Boolean(answer.facts?.length), problem: Boolean(answer.problem?.length), conflicts: found.length === c.disputes.length, report: Boolean(answer.report), actions: answer.actions?.length === 3 };
  const ready = Object.values(parts).every(Boolean);
  return {
    startedAt: b.startedAt, deadline: deadline(b), filedAt: b.filedAt, late: (b.filedAt ?? 0) > deadline(b), read: b.read, asked: b.asked, wrong: b.wrong, star: Boolean(b.star), answer, parts, ready,
    /** What the player has to settle: only what the assistant has found. */
    choices: found, disputes: c.disputes.length, tasks: ready ? tasksOf(c) : [], suggested: b.suggested,
    final: b.final && { ...b.final, next: nextSteps(c) },
  };
}

/** A night that ends badly costs a minute, like every print after the third of a poster half of one. */
const dispatchPenalty = (d?: Dispatch) => (d ? (d.attempts - (d.passedAt ? 1 : 0)) * 60 : 0);
const studioPenalty = (b?: Studio) => (b ? b.work.reduce((n, w) => n + Math.max(0, w.prints - 3) * 30, 0) : 0);
function dispatchState(s: Session, lang: Lang) {
  const { startedAt, attempts, tried, last, passedAt } = s.dispatch!, run = last && dispatchRun(s.courseSeed, last.attempt, last.lanes, lang), { lesson, fact } = deskLesson(lang);
  return {
    startedAt, attempts, passedAt, needed: needed(s.courseSeed, passedAt ? last!.attempt : attempts), tried: tried.map((id) => ({ id, draft: draftOf(id, lang) })), last: run,
    stars: passedAt ? (run!.exact ? 2 : 1) + (attempts === 1 ? 1 : 0) : 0, lesson: passedAt ? lesson : [], fact: passedAt ? fact : '',
  };
}
const starsOf = (w: { prints: number; done: boolean }) => (w.done ? Math.max(1, 4 - w.prints) : 0);
function studioState(s: Session, lang: Lang) {
  const { startedAt, work, free, passedAt } = s.studio!, all = commissionsOf(s.courseSeed, lang);
  // A poster is shown when its turn comes.
  const commissions = all.slice(0, Math.min(all.length, work.filter((w) => w.done).length + 1)).map((c, i) => {
    const w = work[i], last = w && { ...w.last, poster: inLanguage(w.last.poster, lang) };
    return { ...c, prints: w?.prints ?? 0, done: Boolean(w?.done), stars: w ? starsOf(w) : 0, last: last && { poster: last.poster, reply: last.reply, marks: marksOf(c, last) } };
  });
  return { startedAt, passedAt, total: all.length, commissions, free, stars: work.reduce((n, w) => n + starsOf(w), 0), lesson: passedAt ? studioLesson(lang) : [] };
}

/** A swapped card costs half a minute, and so does every try after the third. */
const costly = (tries: unknown[]) => Math.max(0, tries.length - (LENIENT - 1));
const canteenPenalty = (b?: Canteen) => (b ? b.rounds.reduce((n, r) => n + (r.swaps + r.extra + costly(r.tries)) * 30, 0) : 0);
export const swapped = (r: Canteen['rounds'][number]) => ({ swaps: r.swaps + 1, extra: r.extra + costly(r.tries), tries: [], done: false });
function canteenState(s: Session, lang: Lang) {
  const { startedAt, rounds, passedAt } = s.canteen!, done = rounds.filter((r) => r.done).length;
  const cards = Array.from({ length: Math.min(ROUNDS, done + 1) }, (_, i) => {
    const { swaps, tries, done } = rounds[i] ?? { swaps: 0, tries: [], done: false }, card = cardOf(s.courseSeed, i, swaps, lang), last = tries.at(-1);
    return { word: card.word, banned: card.banned.map((b) => b.split('/')[0]), stems: card.banned, swap: canSwap(i) && !done, done, tries: tries.length, stars: done ? Math.max(1, 4 - tries.length) : 0, last: last && { ...last, hit: hitOf(card, last.guesses) }, said: tries.map((x) => ({ clue: x.clue, guess: x.guesses[0].word })) };
  });
  return { startedAt, passedAt, total: ROUNDS, limit: CLUE_LENGTH, lenient: LENIENT, cards, stars: cards.reduce((n, c) => n + c.stars, 0), lesson: passedAt ? canteenLesson(lang) : [] };
}

export function stepOf(s: Session, rewards: Rewards): Step {
  const has = (r: Reward) => rewards.has(s, r), game = s.mode === 'game';
  if (s.finishedAt) return 'done';
  if (game && !s.prologueAt) return 'prologue';
  if (!has('unlock')) return 'unlock';
  if (!has('door')) return !has('pin') ? 'helpdesk' : !has('badge') ? 'email' : game && !s.badgePicked ? 'pickup' : 'door';
  if (!has('robot')) return 'robot';
  if (!has('sorting')) return 'sorting';
  if (!has('report')) return 'briefing';
  if (game && !has('key') && !has('dispatch')) return 'key';
  return !has('dispatch') ? 'dispatch' : !has('studio') ? 'studio' : !has('canteen') ? 'canteen' : game ? 'lobby' : 'done';
}

export function publicState(s: Session, rewards: Rewards, config: Config, now: number, lang: Lang = 'en') {
  const hints = hintsOf(lang), solved = {
    unlock: rewards.has(s, 'unlock'), pin: rewards.has(s, 'pin'), badge: rewards.has(s, 'badge'),
    badgePicked: s.badgePicked, door: rewards.has(s, 'door'), robot: rewards.has(s, 'robot'), sorting: rewards.has(s, 'sorting'), report: rewards.has(s, 'report'), key: rewards.has(s, 'key'), dispatch: rewards.has(s, 'dispatch'), studio: rewards.has(s, 'studio'), canteen: rewards.has(s, 'canteen'), prologue: Boolean(s.prologueAt) || s.mode === 'standalone', voicemail: Boolean(s.voicemail), finished: Boolean(s.finishedAt),
  };
  const opened = Object.values(s.hints).reduce((a, b) => a + b, 0);
  const penalty = opened * LIMITS.hintPenaltySec + sortingPenalty(s.sorting) + briefingPenalty(s.briefing) + dispatchPenalty(s.dispatch) + studioPenalty(s.studio) + canteenPenalty(s.canteen), total = Math.round(((s.finishedAt ?? now) - s.createdAt) / 1000) + penalty;
  const seconds = (from?: number, to?: number) => (from ? Math.max(0, Math.round(((to ?? now) - from) / 1000)) : 0);
  return {
    mode: s.mode, solved, now,
    note: s.password,
    pin: solved.pin ? s.pin : undefined, fact: solved.pin ? factOf(s.pin, lang) : undefined,
    passwordLockedUntil: s.passwordLockedUntil, doorLockedUntil: s.doorLockedUntil,
    // The greeting is the only line that the game itself has written.
    chat: s.chat.map((m, i) => (i ? m : { ...m, text: GREETING[lang] })), chatCount: s.chatCount, mails: s.mails, limits: LIMITS,
    hints: Object.fromEntries((Object.keys(hints) as Task[]).map((task) => {
      const n = s.hints[task] ?? 0;
      return [task, { texts: hints[task].slice(0, n), total: hints[task].length, nextAt: nextHint(s, task, config) }];
    })) as Record<Task, { texts: string[]; total: number; nextAt?: number }>,
    hintsOpened: opened, penalty, createdAt: s.createdAt,
    elapsed: total, rank: rank(total, opened),
    parts: { prologue: seconds(s.createdAt, s.prologueAt ?? s.finishedAt), chapter1: seconds(s.prologueAt, s.doorAt ?? s.finishedAt), chapter2: seconds(s.doorAt, s.robotAt ?? s.finishedAt), chapter3: seconds(s.robotAt, s.sortingAt ?? s.finishedAt), chapter4: seconds(s.sortingAt, s.briefing?.filedAt ?? s.finishedAt), chapter5: seconds(s.briefing?.filedAt, s.dispatch?.passedAt ?? s.finishedAt), chapter6: seconds(s.dispatch?.passedAt, s.studio?.passedAt ?? s.finishedAt), chapter7: seconds(s.studio?.passedAt, s.canteen?.passedAt ?? s.finishedAt) },
    step: stepOf(s, rewards), helper: s.helper?.talk ?? [],
    submission: s.submission, bonus: s.bonus, sorting: s.sorting && sortingState(s), briefing: s.briefing && briefingState(s, lang), dispatch: s.dispatch && dispatchState(s, lang), studio: s.studio && studioState(s, lang), canteen: s.canteen && canteenState(s, lang),
  };
}
export type PublicState = ReturnType<typeof publicState>;
