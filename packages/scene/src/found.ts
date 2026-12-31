import { toWorld, type Solid, type V3 } from './builder.ts';
import type { StageName } from './stages.ts';

/** Scanned things that stand about in the building (tools/assets/props.mjs) with their width, height and depth in metres. */
export const MODELS = {
  flashlight: [0.096, 0.144, 0.305], binder: [0.171, 0.025, 0.2], clipboard: [0.229, 0.042, 0.337], cleaner: [0.09, 0.229, 0.09], toolbox: [0.4, 0.305, 0.271], box: [0.387, 0.342, 0.516],
  clock: [0.132, 0.174, 0.062], medical: [0.525, 0.098, 0.35], notes: [0.196, 0.01, 0.112], pad: [0.223, 0.01, 0.307], thermos: [0.141, 0.32, 0.109], bag: [0.528, 0.575, 0.463],
  sign: [0.3, 0.63, 0.359], bucket: [0.367, 0.56, 0.342], dustpan: [0.332, 0.1, 0.368], spray: [0.157, 0.32, 0.117],
} satisfies Record<string, V3>;
export type ModelName = keyof typeof MODELS;

/** `id` is set for what can be read (`found.<id>` in the texts). `at` is in Blender axes, on the ground of the thing. */
export interface Find { id?: string; model: ModelName; stage: StageName; at: V3; yaw: number }
export const FINDS: Find[] = [
  { id: 'torch', model: 'flashlight', stage: 'office', at: [-3.77, -18.9, 1.1], yaw: 0.9 },
  { id: 'binder', model: 'binder', stage: 'office', at: [-3.77, -18.35, 1.1], yaw: 1.4 },
  { id: 'filter', model: 'clipboard', stage: 'office', at: [-5.25, -14.6, 1.08], yaw: 0.4 },
  { id: 'bottle', model: 'cleaner', stage: 'office', at: [4.95, -20.6, 1.19], yaw: 2.6 },
  { id: 'toolbox', model: 'toolbox', stage: 'office', at: [1.9, 14.5, 0.75], yaw: 0.1 },
  { id: 'parcel', model: 'box', stage: 'sorting', at: [6.8, 17.6, 0], yaw: 0.12 },
  { id: 'log', model: 'clipboard', stage: 'sorting', at: [1.3, 20.84, 0.9], yaw: 0.1 },
  { id: 'clock', model: 'clock', stage: 'suite', at: [4.4, 28.1, 0.62], yaw: 0.3 },
  { id: 'pad', model: 'notes', stage: 'suite', at: [5.3, 26.2, 0.755], yaw: 0.5 },
  { id: 'medical', model: 'medical', stage: 'dispatch', at: [3.62, -8.86, -2.4], yaw: 0.06 },
  { id: 'thermos', model: 'thermos', stage: 'dispatch', at: [5.2, -8.85, -2.4], yaw: 0.8 },
  { id: 'trash', model: 'bag', stage: 'studio', at: [6.75, -7.9, -6.6], yaw: 0.7 },
  { id: 'slip', model: 'pad', stage: 'studio', at: [4.5, -8.9, -5.7], yaw: 0.35 },
  { id: 'order', model: 'notes', stage: 'canteen', at: [2.9, -7.3, -8.86], yaw: 1.2 },
  { model: 'sign', stage: 'office', at: [-1.45, -14.4, 0], yaw: 0.5 },
  { model: 'bucket', stage: 'office', at: [-1.5, -13.8, 0], yaw: 0.9 },
  { model: 'spray', stage: 'office', at: [-7.75, -13.9, 0.92], yaw: 1.2 },
  { model: 'dustpan', stage: 'canteen', at: [5.5, -11.6, -9.9], yaw: 2.4 },
  { model: 'sign', stage: 'canteen', at: [5.0, -11.3, -9.9], yaw: 0.9 },
];
/** What stands on the floor and is too high to step over. */
export const inTheWay = (stage: StageName): Solid[] => FINDS.filter((f) => f.stage === stage && MODELS[f.model][1] > 0.3 && [0, -6.6, -9.9].includes(f.at[2])).map(({ model, at, yaw }) => { const [w, h, d] = MODELS[model], [x, y, z] = toWorld(at); return { center: [x, y + h / 2, z], half: [w / 2, h / 2, d / 2], yaw }; });
