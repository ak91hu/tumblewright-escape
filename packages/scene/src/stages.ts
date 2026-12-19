import type { Builder, V3 } from './builder.ts';
import { buildOffice, buildOutside, OFFICE_VOLUME } from './office.ts';
import { OFFICE_SUN, STORM, type SunSetup } from './sky.ts';
import { buildStairs, STAIRS_VOLUME } from './stairs.ts';
import { buildStreet, STREET_VOLUME } from './street.ts';

/** `res` is the number of light probes along the Blender axes. */
export interface Volume { min: V3; max: V3; res: V3 }
export interface Stage { build(b: Builder): void; outside?(b: Builder): void; volume: Volume; sun?: SunSetup }
export type StageName = 'office' | 'stairs' | 'street';

export const STAGES: Record<StageName, Stage> = {
  office: { build: buildOffice, outside: buildOutside, volume: OFFICE_VOLUME, sun: OFFICE_SUN },
  stairs: { build: buildStairs, volume: STAIRS_VOLUME },
  street: { build: buildStreet, volume: STREET_VOLUME, sun: STORM },
};
