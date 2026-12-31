import type { StageName } from '@tumblewright/scene';
import type { State } from '../api';
import type { Who } from '../engine/people';

/** Where the three people stop on their rounds: [x, y] in Blender axes on the floor of the place. */
export const STOPS: Partial<Record<StageName, { floor: number; stops: Partial<Record<Who, [number, number][]>> }>> = {
  office: { floor: 0, stops: {
    noemi: [[-2.6, -17.6], [2.9, -19.2], [-1.2, -5.6], [4.6, -9.8]],
    mireille: [[-0.9, -14.9], [-6.4, -14], [-0.8, -2], [-6.6, 6.2]],
    subrata: [[-0.4, 7.6], [0.2, -18.6], [-0.6, 1.2], [1.6, -8.9]],
  } },
  sorting: { floor: 0, stops: { mireille: [[5.6, 19.6], [3.4, 19.7]], subrata: [[2.6, 16], [6.3, 19]] } },
  suite: { floor: 0, stops: { noemi: [[1.6, 23], [1, 26.6]], subrata: [[5.9, 24], [2.6, 22.2]] } },
  dispatch: { floor: -3.3, stops: { mireille: [[0.9, -10.2], [6.3, -7.4]], subrata: [[3, -10.4], [6.3, -10.2]] } },
  studio: { floor: -6.6, stops: { noemi: [[2.6, -10.2], [5.8, -10.6]], mireille: [[6.5, -9.3], [2.9, -7.7]] } },
  canteen: { floor: -9.9, stops: { noemi: [[2.4, -9.4], [4.8, -8.4]], mireille: [[4.2, -10.6], [6, -9.6]], subrata: [[6, -7.2], [2.4, -10.7]] } },
};
/** They are where the player has something to do. */
export const workplace = (step: State['step']): StageName => (step === 'sorting' ? 'sorting' : step === 'briefing' || step === 'key' ? 'suite' : step === 'dispatch' || step === 'studio' ? step : step === 'canteen' || step === 'lobby' || step === 'done' ? 'canteen' : 'office');
