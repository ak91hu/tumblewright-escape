import * as clues from '@tumblewright/vault/clues';
import { en } from './en';

export type Key = keyof typeof en;
export type Lang = 'en' | 'hu';
export const LANGUAGES: [Lang, string][] = [['en', 'English'], ['hu', 'Magyar']];
const STORED = 'tw-lang', isLang = (v: string | null): v is Lang => v === 'en' || v === 'hu';

/** English, unless the player has chosen otherwise. A link with `?lang=hu` counts as a choice, so a paired device follows. */
function choose(): Lang {
  const url = new URL(location.href), asked = url.searchParams.get('lang'), stored = localStorage.getItem(STORED);
  if (!isLang(asked)) return isLang(stored) ? stored : 'en';
  localStorage.setItem(STORED, asked);
  url.searchParams.delete('lang');
  history.replaceState(null, '', url);
  return asked;
}
export const LANG = choose();
/** Only Hungarian players load the second table. */
const hu = LANG === 'hu' ? await import('./hu') : undefined, table: Record<Key, string> = hu?.hu ?? en;
export const INBOX = hu?.INBOX ?? clues.INBOX, SIGNS: typeof clues.SIGNS = hu?.SIGNS ?? clues.SIGNS;
export const ROBOT_TEXTS = hu?.ROBOT_TEXTS;
/** Letters that a typeface has to hold before something is drawn with it. */
export const SAMPLE = LANG === 'hu' ? 'Aáőű' : 'A';
if (hu) {
  document.documentElement.lang = LANG;
  document.title = hu.PAGES[location.pathname] ?? document.title;
}
/** The texts of a page are read once, when it loads, so another language loads it again. */
export function setLanguage(lang: Lang) {
  localStorage.setItem(STORED, lang);
  location.reload();
}
/** The end of an address that opens the game in this language on another device. */
export const LINK = LANG === 'en' ? '' : `&lang=${LANG}`;

/** Looks a text up by key and fills {placeholders}. */
export function t(key: Key, values: Record<string, string | number> = {}): string {
  return table[key].replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}
/** A text of several short parts, such as the lines of a sign. */
export const parts = (key: Key) => t(key).split('|');
/** Who says a line, whatever the language: the English name. */
/** Whether there is such a text; for keys that are put together. */
export const has = (key: string): key is Key => key in en;
export const speaker = (key: Key) => en[key].split('|')[0];
/** What the server or the sandbox of the robot has reported, in English, in the words of the player. */
export function told(message: string): string {
  const numbers = message.match(/\d+/g) ?? [];
  return hu?.REPORTS[message.replace(/\d+/g, '#')]?.replace(/#/g, () => numbers.shift() ?? '') ?? message;
}
/** Hungarian sets four digits without a gap. */
export const number = (n: number) => (LANG === 'hu' ? (n < 10000 ? String(n) : String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0')) : n.toLocaleString('en-US'));
/** `long` pads the minutes: 02:14. */
export const time = (seconds: number, long = false) => `${String(Math.floor(seconds / 60)).padStart(long ? 2 : 1, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
/** Office clock: the game evening starts at 6:12 PM. */
export function clock(elapsedSeconds: number) {
  const m = 18 * 60 + 12 + Math.floor(elapsedSeconds / 60), h = Math.floor(m / 60) % 24, minutes = String(m % 60).padStart(2, '0');
  return LANG === 'hu' ? `${h}:${minutes}` : `${h % 12 || 12}:${minutes} ${h < 12 ? 'AM' : 'PM'}`;
}
