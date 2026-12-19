import { en } from './en';

export type Key = keyof typeof en;
/** Looks a text up by key and fills {placeholders}. A further language is another table of the same shape. */
export function t(key: Key, values: Record<string, string | number> = {}): string {
  return en[key].replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}
/** `long` pads the minutes: 02:14. */
export const time = (seconds: number, long = false) => `${String(Math.floor(seconds / 60)).padStart(long ? 2 : 1, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
/** Office clock: the game evening starts at 6:12 PM. */
export function clock(elapsedSeconds: number) {
  const m = 18 * 60 + 12 + Math.floor(elapsedSeconds / 60), h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
