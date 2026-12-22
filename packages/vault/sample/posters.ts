/** Sample posters for room 6. Those of the hosted game are made in the sealed vault. */
import { PARTS_OF, type Commission, type Feature, type Mark, type Poster, type Wish } from '../../../apps/api/src/posters.ts';

const PLAIN: Poster = { subject: 'robot', colour: 'blue', sky: 'sun', count: 'one', look: 'paper', place: 'middle', edge: 'none', word: 'SAMPLE' };
export const COMMISSIONS = 3;
export const commissionsOf = (_seed: string): Commission[] => (['robot', 'cup', 'key'] as const).map((subject) => ({ features: ['subject', 'colour', 'sky', 'word'], target: { ...PLAIN, subject }, limit: 160 }));
export function printed(seed: string, round: number, wish: Wish, last?: { poster: Poster; said: Feature[] }): { poster: Poster; said: Feature[] } {
  const { features, target } = commissionsOf(seed)[round], poster = { ...target };
  for (const f of features) Object.assign(poster, { [f]: wish[f] ?? last?.poster[f] ?? (f === 'word' ? 'GUESS' : (PARTS_OF[f] as readonly string[]).find((v) => v !== target[f])) });
  return { poster, said: features.filter((f) => wish[f] !== null || last?.said.includes(f)) };
}
export const marksOf = ({ features, target }: Commission, { poster, said }: { poster: Poster; said: Feature[] }): Partial<Record<Feature, Mark>> => Object.fromEntries(features.map((f) => [f, poster[f] === target[f] ? 'match' : said.includes(f) ? 'other' : 'guess']));
export const freePrint = (wish: Wish): Poster => ({ ...PLAIN, ...Object.fromEntries(Object.entries(wish).filter(([k, v]) => k !== 'reply' && v !== null)) });
export const LESSON = ['Sample lesson 1.', 'Sample lesson 2.', 'Sample lesson 3.'];
