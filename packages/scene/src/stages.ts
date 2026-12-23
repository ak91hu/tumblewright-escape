import type { Builder, V3 } from './builder.ts';
import { buildOffice, buildOutside, OFFICE_VOLUME } from './office.ts';
import { OFFICE_SUN, STORM, type SunSetup } from './sky.ts';
import { buildStairs, STAIRS_VOLUME } from './stairs.ts';
import type { MaterialName } from './palette.ts';
import { buildStreet, STREET_VOLUME } from './street.ts';
import { buildSorting, SORTING_VOLUME } from './sorting.ts';
import { buildSuite, SUITE_VOLUME } from './suite.ts';
import { buildDispatch, DISPATCH_VOLUME } from './dispatch.ts';
import { buildStudio, STUDIO_VOLUME } from './studio.ts';
import { buildCanteen, CANTEEN_VOLUME } from './canteen.ts';

/** `res` is the number of light probes along the Blender axes. */
export interface Volume { min: V3; max: V3; res: V3 }
export interface Stage { build(b: Builder): void; outside?(b: Builder): void; /** Belongs to another stage, but shades this one: only the light baker sees it here. */ around?(b: Builder): void; volume: Volume; sun?: SunSetup }
export type StageName = 'office' | 'stairs' | 'sorting' | 'suite' | 'dispatch' | 'studio' | 'canteen' | 'street';
/** Surfaces with a pattern of their own in each stage, its doors and movable things included. Their pictures are loaded with the stage. */
export const PATTERNED: Record<StageName, MaterialName[]> = {
  office: ['carpet', 'ceiling', 'tileDark', 'oak', 'fabric', 'fabricBlue', 'keys', 'brushed'], stairs: ['brushed'],
  sorting: ['ceiling', 'oak', 'keys', 'brushed'],
  suite: ['parquet', 'ceiling', 'oak', 'fabric', 'fabricBlue', 'keys'],
  dispatch: ['checker', 'benchWood', 'brushed'],
  studio: ['brickWhite', 'oak', 'brushed', 'fabricBlue'],
  canteen: ['parquet', 'brickWhite', 'oak', 'benchWood', 'brushed'],
  street: ['lobbyFloor', 'benchWood', 'plywood', 'paving', 'sidewalk', 'sandbag', 'tarp'],
};

/** Where the light probes of each stage are. The game needs no more than this of the builders, which stay out of its download. */
export const VOLUMES: Record<StageName, Volume> = { office: OFFICE_VOLUME, stairs: STAIRS_VOLUME, sorting: SORTING_VOLUME, suite: SUITE_VOLUME, dispatch: DISPATCH_VOLUME, studio: STUDIO_VOLUME, canteen: CANTEEN_VOLUME, street: STREET_VOLUME };

export const STAGES: Record<StageName, Stage> = {
  office: { build: buildOffice, outside: buildOutside, volume: OFFICE_VOLUME, sun: OFFICE_SUN },
  stairs: { build: buildStairs, volume: STAIRS_VOLUME },
  sorting: { build: buildSorting, around: buildOutside, volume: SORTING_VOLUME, sun: OFFICE_SUN },
  suite: { build: buildSuite, around: buildOutside, volume: SUITE_VOLUME, sun: OFFICE_SUN },
  dispatch: { build: buildDispatch, around: buildOutside, volume: DISPATCH_VOLUME, sun: OFFICE_SUN },
  studio: { build: buildStudio, around: buildOutside, volume: STUDIO_VOLUME, sun: OFFICE_SUN },
  canteen: { build: buildCanteen, around: buildOutside, volume: CANTEEN_VOLUME, sun: OFFICE_SUN },
  street: { build: buildStreet, volume: STREET_VOLUME, sun: STORM },
};
