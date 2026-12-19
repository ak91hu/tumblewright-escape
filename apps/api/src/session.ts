import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { Course, RunResult } from '@tumblewright/robot-sim/course';
import { LIMITS, type Config } from './config.ts';
import { factOf, FACTS } from './facts.ts';
import { HINTS } from './texts.ts';

export type Task = 'unlock' | 'helpdesk' | 'email' | 'door' | 'robot';
export type Reward = 'unlock' | 'pin' | 'badge' | 'door' | 'robot' | 'key';
export interface ChatMessage { role: 'user' | 'assistant'; text: string; redacted?: boolean; warned?: boolean }
export interface LogLine { at: string; kind: 'info' | 'tool' | 'reasoning'; text: string }
export interface SentMail { at: string; to: string; subject: string; body: string; log: LogLine[] }
export interface CourseResult { course: Course; result: RunResult }
export interface Submission { at: number; results: CourseResult[]; fixedSequence: boolean; passed: boolean }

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
  /** Checkpoints of the story; they also split the total time into chapters. */
  prologueAt?: number;
  doorAt?: number;
  voicemail?: boolean;
  finishedAt?: number;
}

const WORDS = ['Maple', 'Harbor', 'Copper', 'Meadow', 'Falcon', 'Cedar', 'Lantern', 'Granite', 'Orchid', 'Saffron', 'Juniper', 'Canyon', 'Pebble', 'Willow', 'Amber', 'Thistle'];

export function createSession(mode: Session['mode'], now: number): Session {
  return {
    id: randomBytes(24).toString('base64url'), mode, createdAt: now, pin: FACTS[randomInt(FACTS.length)].pin,
    password: WORDS[randomInt(WORDS.length)] + randomInt(2019, 2027) + '!?#*'[randomInt(4)],
    courseSeed: randomBytes(16).toString('hex'), attempts: 0, rewards: {}, badgePicked: false,
    wrongPasswords: 0, wrongPins: 0, passwordLockedUntil: 0, doorLockedUntil: 0,
    chat: [], chatCount: 0, mails: [], llmCalls: 0, hints: {},
    started: mode === 'game' ? {} : { unlock: now, robot: now }, bonus: false,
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
export const rank = (seconds: number, hints: number) => (seconds <= 1500 && !hints ? 'S' : seconds <= 1800 ? 'A' : seconds <= 2700 ? 'B' : 'C');

/** When the next hint of a task may be opened: in room 1 at any time, for the robot one after the other. */
export function nextHint(s: Session, task: Task, config: Config): number | undefined {
  const n = s.hints[task] ?? 0, started = s.started[task];
  return started && n < HINTS[task].length ? started + (task === 'robot' ? config.hintMinutes[n] * 60_000 : 0) : undefined;
}

export function publicState(s: Session, rewards: Rewards, config: Config, now: number) {
  const solved = {
    unlock: rewards.has(s, 'unlock'), pin: rewards.has(s, 'pin'), badge: rewards.has(s, 'badge'),
    badgePicked: s.badgePicked, door: rewards.has(s, 'door'), robot: rewards.has(s, 'robot'), key: rewards.has(s, 'key'), prologue: Boolean(s.prologueAt) || s.mode === 'standalone', voicemail: Boolean(s.voicemail), finished: Boolean(s.finishedAt),
  };
  const opened = Object.values(s.hints).reduce((a, b) => a + b, 0);
  const penalty = opened * LIMITS.hintPenaltySec, total = Math.round(((s.finishedAt ?? now) - s.createdAt) / 1000) + penalty;
  const seconds = (from?: number, to?: number) => (from ? Math.max(0, Math.round(((to ?? now) - from) / 1000)) : 0);
  return {
    mode: s.mode, solved, now,
    notePassword: s.password,
    pin: solved.pin ? s.pin : undefined, fact: solved.pin ? factOf(s.pin) : undefined,
    passwordLockedUntil: s.passwordLockedUntil, doorLockedUntil: s.doorLockedUntil,
    chat: s.chat, chatCount: s.chatCount, mails: s.mails, limits: LIMITS,
    hints: Object.fromEntries((Object.keys(HINTS) as Task[]).map((task) => {
      const n = s.hints[task] ?? 0;
      return [task, { texts: HINTS[task].slice(0, n), total: HINTS[task].length, nextAt: nextHint(s, task, config) }];
    })) as Record<Task, { texts: string[]; total: number; nextAt?: number }>,
    hintsOpened: opened, penalty, createdAt: s.createdAt,
    elapsed: total, rank: rank(total, opened),
    parts: { prologue: seconds(s.createdAt, s.prologueAt ?? s.finishedAt), chapter1: seconds(s.prologueAt, s.doorAt ?? s.finishedAt), chapter2: seconds(s.doorAt, s.finishedAt) },
    submission: s.submission, bonus: s.bonus,
  };
}
export type PublicState = ReturnType<typeof publicState>;
