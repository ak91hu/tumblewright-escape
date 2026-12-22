/** Room 5: what the game and the server exchange about the tasks of the night desk. The tasks themselves are in packages/vault. */
/** 0: the machine alone, 1: the machine, then a person checks, 2: a person. */
export type Lane = 0 | 1 | 2;
export interface Card {
  id: string; title: string; text: string;
  /** What happens when the result is wrong. */
  stakes: string;
  /** Minutes that a person needs for the task, and minutes for checking the work of the machine. */
  minutes: number; check: number;
}
export interface Sent { card: Card; lane: Lane; ok: boolean; saved: number; why: string }
export const DECK = 12, TRIES = 4;
export const savedBy = ({ minutes, check }: Card, lane: Lane) => (lane === 0 ? minutes : lane === 1 ? minutes - check : 0);
