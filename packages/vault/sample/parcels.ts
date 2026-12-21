/** Sample photos for room 3. The recipe of the hosted game is in the sealed vault. */
import { hash, judge, random, train, truth, type Parcel, type Photo } from '@tumblewright/classifier';

export interface Pool { photos: Photo[]; start: string[] }
export const SLOTS = 12;
const either = <T>(r: () => number, a: T, b: T) => (r() < 0.5 ? a : b);
const every = (seed: string, spots: readonly Parcel['spot'][]): Parcel[] => {
  const r = random(hash(seed));
  return (['glass', 'weight'] as const).flatMap((mark) => (['red', 'blue'] as const).flatMap((tape) => (['brown', 'white'] as const).flatMap((card) => (['dark', 'light'] as const).flatMap((mat) => spots.map((spot) => ({ mark, tape, card, mat, spot, seed: Math.floor(r() * 2 ** 31) }))))))
    .map((p) => ({ p, k: r() })).sort((a, b) => a.k - b.k).map(({ p }, i) => ({ ...p, id: `p${i + 1}` }));
};
export function makePool(seed: string): Pool {
  const r = random(hash(seed)), photos = every(`pool.${seed}`, ['left', 'right']).map((p) => ({ ...p, tag: truth(p) })), start = photos.map((p) => ({ id: p.id, k: r() })).sort((a, b) => a.k - b.k).slice(0, SLOTS).map(({ id }) => id);
  return { photos, start };
}
export const makePractice = (seed: string): Parcel[] => every(`practice.${seed}`, [either(random(hash(seed)), 'left', 'right')]).slice(0, 8);
export const makeExam = (seed: string, attempt: number): Parcel[] => every(`exam.${seed}.${attempt}`, ['left', 'right']);
export function examine(photos: Photo[], parcels: Parcel[]): Parcel[] {
  const model = train(photos);
  return parcels.filter((p) => !judge(model, p).right);
}
