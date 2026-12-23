import { BAR, BEACON, BELT, CANTEEN, CONSOLE, CONSOLE_BELOW, DISPATCH, ENTRANCE, FIRE, FIRE_DOOR, MEETING, OFFICE, PRINTER, SORTING, STUDIO, SUITE, TARGET, type V3 } from '@tumblewright/scene';
import type { Piece } from '../near';
import type { Menu, Mode, Place } from './store';

export type Ambience = 'title' | 'flood' | Exclude<Place, 'prologue'>;
/** A loop that never stops. Without a place it is everywhere. */
export interface Bed { name: string; gain?: number; at?: V3 }
/** Something that happens now and then, `every` so many seconds, somewhere in the box `at`. */
export interface Happening { name: string; every: [number, number]; gain?: number; rate?: [number, number]; at?: [V3, V3]; dry?: boolean }
export interface Scene {
  /** Length of the echo in seconds, and its share. */
  echo: [number, number];
  /** Where a player usually stands; the balance is checked from there. */
  ear: V3;
  beds: Bed[]; now: Happening[];
}

const { x: fx, y: fy } = FIRE_DOOR, night = DISPATCH.z, print = STUDIO.z, bar = CANTEEN.z, windows = OFFICE.x1 + 0.6;
const drip = (at: V3, every: [number, number], gain = 1): Happening => ({ name: 'drip', every, gain, rate: [0.8, 1.3], at: [[at[0] - 1.2, at[1] - 1.2, at[2]], [at[0] + 1.2, at[1] + 1.2, at[2]]] });
const front = (y0: number, y1: number): [V3, V3] => [[windows, y0, 1.6], [windows + 1, y1, 2.6]];

/** How every place of the game sounds. The levels of the sounds themselves are in tools/audio/sounds.py. */
export const PLACES: Record<Ambience, Scene> = {
  // Behind the title the camera floats in the flooded stairwell.
  title: { echo: [2.4, 0.5], ear: [fx, fy - 4, 1], beds: [{ name: 'flood', gain: 0.6 }], now: [drip([fx, fy - 3, 1.2], [1.5, 4]), { name: 'groan', every: [14, 28], gain: 0.5, rate: [0.8, 1] }] },
  flood: { echo: [2.4, 0.5], ear: [fx, fy - 4, 1], beds: [{ name: 'flood' }], now: [drip([fx, fy - 3, 1.2], [0.8, 2.6]), { name: 'groan', every: [8, 17], rate: [0.85, 1.15] }, { name: 'pipe', every: [12, 26], rate: [0.8, 1], at: [[fx - 2, fy - 6, 2], [fx + 2, fy - 1, 2.6]] }] },
  office: {
    echo: [0.5, 0.2], ear: [1, -6, 1.6],
    // Kate's computer has been running all day, and so has its fan. Outside the autumn wind goes through the trees.
    beds: [{ name: 'air' }, { name: 'wind', at: [windows, -7, 1.6] }, { name: 'fan', at: [TARGET.x + 0.35, TARGET.monitorY + 0.1, 0.9] }, { name: 'tube', at: [-3.8, -15.5, 2.7] }, { name: 'tube', at: [2, 3, 2.7] }],
    now: [
      drip([fx, fy + 1, 0.2], [2.5, 8]), { name: 'settle', every: [24, 55], at: [[-8, -18, 3], [8, 8, 3]] }, { name: 'bird', every: [9, 24], rate: [0.94, 1.06], at: front(-18, 6) },
      { name: 'gust', every: [22, 48], rate: [0.9, 1.1], at: front(-14, 4) }, { name: 'pipe', every: [30, 65], rate: [0.9, 1.1], at: [[-3, -13, 2.6], [3, -9, 2.8]] },
      // The drain in the kitchen has not forgotten the flood.
      { name: 'cooler', every: [20, 45], rate: [0.85, 1.1], at: [[-5, -15, 0.8], [-4, -14, 0.9]] },
    ],
  },
  meeting: {
    echo: [0.45, 0.18], ear: [MEETING.x + 3.5, MEETING.y + 2, 1.6],
    beds: [{ name: 'air' }, { name: 'wind', at: [windows, MEETING.y + 3, 1.6], gain: 0.9 }, { name: 'tube', at: [MEETING.x + 4, MEETING.y + 3, 2.7] }, { name: 'fan', at: [MEETING.x + 4, MEETING.y + 5.8, 1.6], gain: 0.7 }],
    now: [{ name: 'bird', every: [10, 26], rate: [0.94, 1.06], at: front(MEETING.y, MEETING.y + 6) }, { name: 'gust', every: [26, 55], rate: [0.9, 1.1], at: front(MEETING.y, MEETING.y + 6) }, { name: 'settle', every: [26, 60], at: [[0, 9.5, 3], [7, 14.5, 3]] }],
  },
  sorting: {
    echo: [0.9, 0.3], ear: [CONSOLE.x, CONSOLE.y - 1.2, 1.6],
    beds: [{ name: 'air' }, { name: 'fan', at: [CONSOLE.x, CONSOLE.y, 0.6] }, { name: 'tube', at: [2.4, BELT.y, 2.7] }, { name: 'wind', at: [windows, SORTING.y0 + 3, 1.6], gain: 0.7 }],
    // The compressor of the arm lets off air, the scanner looks for something to read, and somewhere a parcel shifts.
    now: [{ name: 'hiss', every: [9, 21], rate: [0.9, 1.1], gain: 0.8, at: [[3.2, BELT.y - 0.5, 0.6], [3.4, BELT.y - 0.3, 0.6]] }, { name: 'parcel', every: [20, 45], gain: 0.7, rate: [0.8, 1], at: [[0, BELT.y + 1.6, 1], [4, BELT.y + 1.6, 1]] }, { name: 'beep', every: [12, 30], gain: 0.8, at: [[2.5, BELT.y, 1.4], [3, BELT.y, 1.4]] }, { name: 'relay', every: [5, 14], gain: 0.8, at: [[4, BELT.y, 1], [4.4, BELT.y, 1]] }],
  },
  suite: {
    echo: [0.42, 0.16], ear: [3.2, SUITE.y0 + 3, 1.6],
    // An old clock on the sideboard, the fan of the computer, and paper that will not lie still.
    beds: [{ name: 'air', gain: 0.9 }, { name: 'clock', at: [1.9, SUITE.y0 + 6.7, 0.9], gain: 1.4 }, { name: 'fan', at: [3.5, SUITE.y0 + 4.1, 0.5], gain: 0.8 }, { name: 'wind', at: [windows, SUITE.y0 + 3, 1.6] }],
    now: [{ name: 'rustle', every: [6, 15], gain: 0.9, rate: [0.8, 1], at: [[0, SUITE.y0 + 0.8, 0.1], [6.5, SUITE.y0 + 6.3, 0.1]] }, { name: 'settle', every: [26, 60], at: [[0, SUITE.y0 + 0.8, 3], [7, SUITE.y0 + 6.8, 3]] }, { name: 'gust', every: [18, 40], rate: [0.8, 1], at: front(SUITE.y0, SUITE.y1) }, { name: 'bird', every: [18, 45], rate: [0.94, 1.06], at: front(SUITE.y0, SUITE.y1) }],
  },
  dispatch: {
    echo: [0.8, 0.26], ear: [1.6, -9, night + 1.6],
    // The blower keeps the tubes under pressure, the radiators tick, and now and then a carrier shoots past.
    beds: [{ name: 'air' }, { name: 'clock', at: [4.3, -6.2, night + 2.4], gain: 1.2 }, { name: 'fan', at: [6.6, -6.4, night + 0.5], gain: 1.4 }, { name: 'wind', at: [windows, -9.3, night + 1.6], gain: 0.8 }],
    now: [{ name: 'hiss', every: [9, 20], gain: 0.8, rate: [0.7, 0.95], at: [[2.5, -6.3, night + 2.2], [6, -6.3, night + 2.2]] }, { name: 'tubeRush', every: [16, 34], gain: 0.7, rate: [0.9, 1.1], at: [[1, -6.6, night + 2.5], [6, -6.3, night + 2.6]] }, { name: 'radiator', every: [7, 18], rate: [0.9, 1.1], at: [[7, -10.4, night + 0.5], [7, -8.2, night + 0.5]] }, { name: 'pipe', every: [28, 60], gain: 0.8, at: [[0, -12, night + 2.7], [5, -7, night + 2.8]] }],
  },
  studio: {
    echo: [0.95, 0.3], ear: [2.75, -9.2, print + 1.6],
    // The computer plays the radio; somebody has left it on.
    beds: [{ name: 'air', gain: 0.8 }, { name: 'radio', at: [CONSOLE_BELOW.studio.x, CONSOLE_BELOW.studio.y, print + 1], gain: 0.8 }, { name: 'tube', at: [3.2, -9, print + 2.8] }, { name: 'fan', at: [PRINTER.x, PRINTER.y, print + 0.8], gain: 0.8 }],
    now: [{ name: 'rustle', every: [8, 20], gain: 0.8, rate: [0.8, 1.05], at: [[2, -11, print + 0.9], [6, -7, print + 0.9]] }, { name: 'radiator', every: [10, 26], rate: [0.9, 1.1], at: [[6.9, -10.4, print + 0.5], [6.9, -8.2, print + 0.5]] }, { name: 'relay', every: [6, 15], gain: 0.8, at: [[PRINTER.x, PRINTER.y, print + 1], [PRINTER.x + 0.5, PRINTER.y, print + 1]] }],
  },
  canteen: {
    echo: [0.55, 0.2], ear: [2.7, -10, bar + 1.6],
    // The fridge hums, the coffee machine keeps its water hot, and outside it is still windy.
    beds: [{ name: 'air', gain: 0.9 }, { name: 'fan', at: [0.42, -6.2, bar + 0.5], gain: 1.3 }, { name: 'tube', at: [2.1, -8.3, bar + 2.6] }, { name: 'wind', at: [windows, -9.3, bar + 1.6], gain: 0.7 }],
    now: [{ name: 'hiss', every: [12, 28], gain: 0.8, rate: [0.8, 1], at: [[4, BAR.y + 0.3, bar + 1.3], [4.2, BAR.y + 0.4, bar + 1.3]] }, { name: 'clink', every: [8, 20], rate: [0.92, 1.08], at: [[2, -6.1, bar + 1.2], [4.6, -6.1, bar + 1.4]] }, { name: 'cooler', every: [22, 48], gain: 0.7, rate: [0.8, 1], at: [[0.3, -6.3, bar + 0.8], [0.5, -6.2, bar + 1]] }],
  },
  stairs: {
    echo: [2.6, 0.6], ear: [fx, fy - 2, 1.6 - 3.3],
    // The last of the flood runs down the steps.
    beds: [{ name: 'shaft' }, { name: 'pour', at: [fx, fy - 3.4, -6], gain: 1.4 }],
    now: [drip([fx, fy - 3, -3], [1, 3.2]), { name: 'settle', every: [14, 30], gain: 0.8, rate: [0.7, 0.9] }, { name: 'pipe', every: [10, 24], rate: [0.8, 1.05], at: [[fx - 2, fy - 6, -8], [fx + 2, fy - 1, 2]] }, { name: 'gust', every: [22, 45], gain: 0.6, rate: [0.7, 0.85] }],
  },
  lobby: {
    echo: [1.5, 0.45], ear: [-3.4, -1.5, 1.6],
    beds: [{ name: 'shaft' }, { name: 'rain', at: [2, ENTRANCE.y, 1.5], gain: 1.3 }],
    now: [drip([-3, -2, 0.5], [1, 3]), { name: 'spark', every: [7, 18], gain: 0.7, rate: [0.9, 1.1], at: [[-5, -8, 2.8], [-2, 2, 2.8]] }, { name: 'debris', every: [18, 40], gain: 0.7, rate: [0.85, 1.1], at: [[-6, -9, 1], [-2, 3, 2.5]] }, { name: 'gust', every: [14, 30], rate: [0.8, 1], at: [[0, -5, 1.5], [1, -3, 2]] }],
  },
  street: {
    echo: [0.35, 0.12], ear: [8, -6, 1.6],
    beds: [{ name: 'rain', gain: 0.85 }, { name: 'wind', gain: 0.9 }, { name: 'fire', at: FIRE, gain: 1.5 }],
    now: [
      { name: 'relay', every: [1.3, 1.3], gain: 5, at: [BEACON, BEACON] }, { name: 'alarm', every: [15, 30], dry: true }, { name: 'siren', every: [28, 60], dry: true, rate: [0.94, 1.03] }, { name: 'gust', every: [9, 22], rate: [0.75, 1] },
      { name: 'debris', every: [16, 36], rate: [0.8, 1.1], at: [[0, -20, 3], [2, 8, 9]] }, { name: 'spark', every: [8, 20], rate: [0.9, 1.1], at: [[12, -8, 4], [13, 6, 5]] },
    ],
  },
};

/** At arm's length, 1.6 m, a sound with a place is this much louder than its own level; at 3 m it has that level. */
export const NEARBY = 1.6, REACH = { near: 1.6, fall: 1.1 };
/** What the distance leaves of a sound. */
export const carry = (metres: number) => (NEARBY * REACH.near) / (REACH.near + REACH.fall * (Math.max(REACH.near, metres) - REACH.near));

const SCREENS: Mode[] = ['seat', 'tv', 'watch', 'sorter', 'line', 'desk', 'dispatch', 'tubes', 'canteen', 'flap'];
/** The piece that fits the moment. In the print studio the radio plays. */
export function pieceFor({ started, menu, place, mode, hurry = false }: { started: boolean; menu: Menu; place: Place; mode: Mode; hurry?: boolean }): Piece | undefined {
  if (!started) return 'title';
  if (menu === 'end' || place === 'street' || place === 'lobby') return 'after';
  if (place === 'prologue' || hurry) return 'tense';
  if (place === 'studio') return undefined;
  return SCREENS.includes(mode) ? 'work' : 'calm';
}
