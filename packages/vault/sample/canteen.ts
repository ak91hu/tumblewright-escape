/** Sample cards for room 7. Those of the hosted game are in the sealed vault. */
import { fold } from '../../../apps/api/src/canteen.ts';
import type { Lang } from '../../../apps/api/src/texts.ts';

export interface Card { word: string; banned: string[]; other: string[]; tells: string[]; clue: string }
const CARDS: Card[] = ['cup', 'letter', 'clock', 'robot'].map((word) => ({ word, banned: ['forbidden'], other: [], tells: [], clue: 'A sample of something.' }));
export const ROUNDS = CARDS.length;
export const cardOf = (_seed: string, round: number, _swaps: number, _lang: Lang = 'en'): Card => CARDS[round];
export const canSwap = (round: number) => round < 3;
export const hitOf = ({ word }: Card, guesses: { word: string }[]) => guesses.findIndex((g) => fold(g.word) === word);
export const cardsOf = (_lang: Lang = 'en') => CARDS;
export const clueFor = (_word: string, _lang: Lang = 'en') => 'A sample of something.';
export const LESSON = ['Sample lesson 1.', 'Sample lesson 2.', 'Sample lesson 3.'];
export const lessonOf = (_lang: Lang) => LESSON;
