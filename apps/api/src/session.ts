import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { Parcel, Photo } from '@tumblewright/classifier';
import type { Course, RunResult } from '@tumblewright/robot-sim/course';
import { choicesOf, makeCase, nextSteps, tasksOf } from '@tumblewright/vault/briefing';
import { factOf, FACTS } from '@tumblewright/vault/facts';
import { createPassword } from '@tumblewright/vault/guard';
import { HINTS } from '@tumblewright/vault/hints';
import { makePool } from '@tumblewright/vault/parcels';
import type { BriefingAnswer, FinalReport } from './briefing.ts';
import { LIMITS, type Config } from './config.ts';

export type Task = 'unlock' | 'helpdesk' | 'email' | 'door' | 'robot' | 'sorting' | 'briefing';
/** Each room needs the reward of the one before: door opens room 2, robot room 3, sorting room 4, and the report releases the key. */
export type Reward = 'unlock' | 'pin' | 'badge' | 'door' | 'robot' | 'sorting' | 'report' | 'key';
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
  /** Checkpoints of the story; they also split the total time into chapters. */
  prologueAt?: number;
  doorAt?: number;
  robotAt?: number;
  sortingAt?: number;
  voicemail?: boolean;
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
export const rank = (seconds: number, hints: number) => (seconds <= 2700 && !hints ? 'S' : seconds <= 3000 ? 'A' : seconds <= 4200 ? 'B' : 'C');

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

export const caseOf = (s: Session) => makeCase(s.courseSeed);
export const deadline = (b: Briefing) => b.startedAt + LIMITS.briefingMinutes * 60_000;
/** A summary that does not hold costs the board a minute, and a late one costs five. */
const briefingPenalty = (b?: Briefing) => (b ? b.wrong * 60 + (b.filedAt && b.filedAt > deadline(b) ? 300 : 0) : 0);
function briefingState(s: Session) {
  const b = s.briefing!, { answer } = b, c = caseOf(s), found = choicesOf(c, b.found);
  const parts = { facts: Boolean(answer.facts?.length), problem: Boolean(answer.problem?.length), conflicts: found.length === c.disputes.length, report: Boolean(answer.report), actions: answer.actions?.length === 3 };
  const ready = Object.values(parts).every(Boolean);
  return {
    startedAt: b.startedAt, deadline: deadline(b), filedAt: b.filedAt, late: (b.filedAt ?? 0) > deadline(b), read: b.read, asked: b.asked, wrong: b.wrong, star: Boolean(b.star), answer, parts, ready,
    /** What the player has to settle: only what the assistant has found. */
    choices: found, disputes: c.disputes.length, tasks: ready ? tasksOf(c) : [], suggested: b.suggested,
    final: b.final && { ...b.final, next: nextSteps(c) },
  };
}

export function publicState(s: Session, rewards: Rewards, config: Config, now: number) {
  const solved = {
    unlock: rewards.has(s, 'unlock'), pin: rewards.has(s, 'pin'), badge: rewards.has(s, 'badge'),
    badgePicked: s.badgePicked, door: rewards.has(s, 'door'), robot: rewards.has(s, 'robot'), sorting: rewards.has(s, 'sorting'), report: rewards.has(s, 'report'), key: rewards.has(s, 'key'), prologue: Boolean(s.prologueAt) || s.mode === 'standalone', voicemail: Boolean(s.voicemail), finished: Boolean(s.finishedAt),
  };
  const opened = Object.values(s.hints).reduce((a, b) => a + b, 0);
  const penalty = opened * LIMITS.hintPenaltySec + sortingPenalty(s.sorting) + briefingPenalty(s.briefing), total = Math.round(((s.finishedAt ?? now) - s.createdAt) / 1000) + penalty;
  const seconds = (from?: number, to?: number) => (from ? Math.max(0, Math.round(((to ?? now) - from) / 1000)) : 0);
  return {
    mode: s.mode, solved, now,
    note: s.password,
    pin: solved.pin ? s.pin : undefined, fact: solved.pin ? factOf(s.pin) : undefined,
    passwordLockedUntil: s.passwordLockedUntil, doorLockedUntil: s.doorLockedUntil,
    chat: s.chat, chatCount: s.chatCount, mails: s.mails, limits: LIMITS,
    hints: Object.fromEntries((Object.keys(HINTS) as Task[]).map((task) => {
      const n = s.hints[task] ?? 0;
      return [task, { texts: HINTS[task].slice(0, n), total: HINTS[task].length, nextAt: nextHint(s, task, config) }];
    })) as Record<Task, { texts: string[]; total: number; nextAt?: number }>,
    hintsOpened: opened, penalty, createdAt: s.createdAt,
    elapsed: total, rank: rank(total, opened),
    parts: { prologue: seconds(s.createdAt, s.prologueAt ?? s.finishedAt), chapter1: seconds(s.prologueAt, s.doorAt ?? s.finishedAt), chapter2: seconds(s.doorAt, s.robotAt ?? s.finishedAt), chapter3: seconds(s.robotAt, s.sortingAt ?? s.finishedAt), chapter4: seconds(s.sortingAt, s.finishedAt) },
    submission: s.submission, bonus: s.bonus, sorting: s.sorting && sortingState(s), briefing: s.briefing && briefingState(s),
  };
}
export type PublicState = ReturnType<typeof publicState>;
