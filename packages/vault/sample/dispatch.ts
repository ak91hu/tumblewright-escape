/** Sample tasks for room 5. Those of the hosted game are in the sealed vault. */
import type { Lang } from '../../../apps/api/src/texts.ts';
import { savedBy, type Card, type Lane, type Sent } from '../../../apps/api/src/dispatch.ts';

const NAMES = ['the machine alone', 'the machine, then a check', 'a person'], laneAt = (i: number) => (i % 3) as Lane;
const deck = (attempt: number): Card[] => Array.from({ length: 12 }, (_, i) => ({ id: `s${attempt % 2}${i}`, title: `Sample task ${i + 1}`, text: `This copy of the game has sample tasks. This one belongs to: ${NAMES[laneAt(i)]}.`, stakes: 'Nothing happens.', minutes: 30, check: 10 }));
export const cardsOf = (_seed: string, attempt: number, _lang: Lang = 'en'): Card[] => deck(attempt);
export const draftOf = (id: string, _lang: Lang = 'en') => `Sample draft for ${id}.`;
export const best = (seed: string, attempt: number) => cardsOf(seed, attempt).reduce((n, c, i) => n + savedBy(c, laneAt(i)), 0);
export const needed = (seed: string, attempt: number) => best(seed, attempt) - 20;
export function dispatchRun(seed: string, attempt: number, lanes: Record<string, Lane>, _lang: Lang = 'en') {
  const sent: Sent[] = cardsOf(seed, attempt).map((card, i) => { const lane = lanes[card.id], ok = lane >= laneAt(i); return { card, lane, ok, saved: ok ? savedBy(card, lane) : 0, why: 'Sample reason.' }; });
  const saved = sent.reduce((n, s) => n + s.saved, 0), mishaps = sent.filter((s) => !s.ok).length;
  return { sent, saved, mishaps, needed: needed(seed, attempt), passed: !mishaps && saved >= needed(seed, attempt), exact: saved === best(seed, attempt) };
}
export const LESSON = ['Sample lesson 1.', 'Sample lesson 2.', 'Sample lesson 3.'];
export const FACT = 'Sample fact.';
export const lessonOf = (_lang: Lang) => ({ lesson: LESSON, fact: FACT });
