import type { V3 } from './builder.ts';
import type { StageName } from './stages.ts';
import { WELL } from './stairs.ts';
import { SORTING } from './sorting.ts';
import { SUITE } from './suite.ts';
import { CANTEEN, DISPATCH, STUDIO } from './below.ts';

/** Capture point and walls of the reflection of each stage, Blender axes. */
export const PROBES: Record<StageName, { at: V3; lo: V3; hi: V3 }> = {
  office: { at: [0.2, -5.2, 1.35], lo: [-8.2, -12, 0], hi: [7.2, 9, 3] },
  stairs: { at: [WELL.x0 + 1.3, WELL.y1 - 1.6, 1.5], lo: [WELL.x0, WELL.y0, -9.9], hi: [WELL.x1, WELL.y1, 6] },
  sorting: { at: [4.6, SORTING.y0 + 1.9, 1.45], lo: [SORTING.x0, SORTING.y0, 0], hi: [SORTING.x1, SORTING.y1, SORTING.h] },
  suite: { at: [3.3, SUITE.y0 + 2.4, 1.4], lo: [SUITE.x0, SUITE.y0, 0], hi: [SUITE.x1, SUITE.y1, SUITE.h] },
  dispatch: { at: [2.6, -8.1, DISPATCH.z + 1.45], lo: [DISPATCH.x0, DISPATCH.y0, DISPATCH.z], hi: [DISPATCH.x1, DISPATCH.y1, DISPATCH.z + DISPATCH.h] },
  studio: { at: [2.4, -8.1, STUDIO.z + 1.45], lo: [STUDIO.x0, STUDIO.y0, STUDIO.z], hi: [STUDIO.x1, STUDIO.y1, STUDIO.z + STUDIO.h] },
  canteen: { at: [3.6, -8.5, CANTEEN.z + 1.45], lo: [CANTEEN.x0, CANTEEN.y0, CANTEEN.z], hi: [CANTEEN.x1, CANTEEN.y1, CANTEEN.z + CANTEEN.h] },
  street: { at: [9, -14, 1.9], lo: [-0.3, -90, 0], hi: [60, 80, 60] },
};
