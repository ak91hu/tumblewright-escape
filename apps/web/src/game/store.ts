import { create } from 'zustand';
import { speaker, t, type Key } from '../i18n';
import { useSession } from '../session';
import { useSettings } from '../settings';
import type { Who } from '../engine/people';
import { sound } from './audio';

/**
 * float, swim, push, cutscene: the prologue. walk: free movement. rest: sitting on a sofa. The other modes fix the
 * camera on one object.
 */
export type Mode = 'float' | 'swim' | 'push' | 'cutscene' | 'walk' | 'rest' | 'seat' | 'note' | 'tv' | 'watch' | 'keypad' | 'zoom' | 'sorter' | 'line' | 'desk' | 'board' | 'reveal' | 'dispatch' | 'tubes' | 'studio' | 'press' | 'canteen' | 'flap';
export type Place = 'prologue' | 'office' | 'meeting' | 'sorting' | 'suite' | 'dispatch' | 'studio' | 'canteen' | 'stairs' | 'lobby' | 'street';
export type Menu = '' | 'title' | 'pause' | 'settings' | 'chapters' | 'credits' | 'casefile' | 'helper' | 'confirm' | 'end';
export interface Prompt { key: 'E' | 'Q' | 'G' | 'R'; label: Key; detail?: Key }

interface GameStore {
  ready: boolean; started: boolean; error: string;
  mode: Mode; place: Place; menu: Menu; pointer: boolean;
  prompts: Prompt[]; subtitle?: { who?: string; text: string }; fade: number; hasKey: boolean; watching: string; unlockedEntrance: boolean;
  /** Seconds of wet clothes that remain. */
  soaked: number;
  /** Seconds since the voicemail started; negative when it is not playing. */
  voicemail: number;
  inspected?: 'note' | 'decoy' | 'object' | 'found';
  /** The thing that the player reads: found.<id> in the texts. */
  reading?: string;
}
export const useGame = create<GameStore>()(() => ({
  ready: false, started: false, error: '', mode: 'walk', place: 'office', menu: 'title', pointer: false,
  prompts: [], fade: 0, hasKey: false, watching: '', unlockedEntrance: false, soaked: 0, voicemail: -1,
}));
export const game = useGame.getState;
export const set = useGame.setState;

let timer: ReturnType<typeof setTimeout>;
const queue: Key[] = [];
/** Shows subtitles one after the other: "Speaker|Text", or "|[sound]" for captions. Returns about how many seconds they take. */
export function say(...keys: Key[]): number {
  queue.length = 0;
  queue.push(...keys);
  return next() + keys.slice(1).reduce((n, k) => n + reading(t(k)), 0);
}
/** Seconds that a line stays. */
const reading = (line: string) => 1.8 + line.split('|')[1].length * 0.062;
/** Shows the next line and returns how long, in seconds. */
function next(): number {
  clearTimeout(timer);
  const key = queue.shift();
  if (!key) { set({ subtitle: undefined }); return 0; }
  const [who, text] = t(key).split('|');
  set({ subtitle: { who: useSettings.getState().speakers && who ? who : undefined, text } });
  const voice = speaker(key), [topic, person, step] = key.split('.');
  let length = 0;
  if (topic === 'talk') length = sound.tell(person as Who, step, text);
  if (voice.startsWith('Kate')) sound.speak(text, 'kate');
  if (voice === 'Robot') sound.speak(text, 'robot');
  if (voice.startsWith('Director') || voice === 'Board line') sound.speak(text, 'director');
  const seconds = Math.max(reading(t(key)), length + 0.5);
  timer = setTimeout(next, seconds * 1000);
  return seconds;
}

export const FREE: Mode[] = ['walk', 'rest', 'float', 'swim', 'push'];
export const PROLOGUE: Mode[] = ['float', 'swim', 'push'];

export interface Goal { kicker: Key; title: Key; steps: [Key, 'done' | 'now' | 'todo'][] }
const steps = (...list: [Key, boolean][]): Goal['steps'] => { const now = list.findIndex(([, done]) => !done); return list.map(([k, done], i) => [k, done ? 'done' : i === now ? 'now' : 'todo']); };

/** The current goal follows from the state on the server and from the place of the player. */
export function goal(): Goal {
  const { solved } = useSession.getState().state!, { place, hasKey, unlockedEntrance, mode } = game();
  if (place === 'prologue') return { kicker: 'room.prologue', title: mode === 'push' ? 'goal.door' : 'goal.reach', steps: steps(['step.float', mode !== 'float'], ['step.swim', mode === 'push'], ['step.force', false]) };
  if (place === 'street') return { kicker: 'room.street', title: 'goal.street', steps: [] };
  if (place === 'lobby') return { kicker: 'room.lobby', title: unlockedEntrance ? 'goal.out' : 'goal.exit', steps: steps(['step.lobby', true], ['step.unlockDoor', unlockedEntrance], ['step.outside', false]) };
  const { dispatch: d, studio, canteen } = useSession.getState().state!, below = place === 'stairs' || place === 'dispatch' || place === 'studio' || place === 'canteen';
  if (hasKey && !solved.dispatch) {
    if (place === 'dispatch' || d) return { kicker: 'room.dispatch', title: 'goal.dispatch', steps: steps(['step.desk', mode === 'dispatch' || Boolean(d?.tried.length || d?.attempts)], ['step.sort', Boolean(d?.attempts)], ['step.night', false]) };
    return { kicker: place === 'stairs' ? 'room.stairs' : 'room.suite', title: place === 'stairs' ? 'goal.enterDispatch' : 'goal.follow', steps: steps(['step.takeKey', true], ['step.stairwell', below], ['step.enterDispatch', false]) };
  }
  if (hasKey && !solved.studio) {
    const work = studio?.commissions ?? [];
    if (place === 'studio' || studio) return { kicker: 'room.studio', title: 'goal.studio', steps: steps(['step.press', mode === 'studio' || Boolean(work[0]?.prints)], ['step.firstPoster', Boolean(work[0]?.done)], ['step.posters', false]) };
    return { kicker: place === 'stairs' ? 'room.stairs' : 'room.dispatch', title: 'goal.enterStudio', steps: steps(['step.night', true], ['step.stairwell', place === 'stairs'], ['step.enterStudio', false]) };
  }
  if (hasKey && !solved.canteen) {
    const cards = canteen?.cards ?? [];
    if (place === 'canteen' || canteen) return { kicker: 'room.canteen', title: 'goal.canteen', steps: steps(['step.till', mode === 'canteen' || Boolean(cards[0]?.tries)], ['step.firstWord', Boolean(cards[0]?.done)], ['step.words', false]) };
    return { kicker: place === 'stairs' ? 'room.stairs' : 'room.studio', title: 'goal.ground', steps: steps(['step.posters', true], ['step.down', false], ['step.enterCanteen', false]) };
  }
  if (hasKey) return { kicker: 'room.canteen', title: 'goal.lobby', steps: steps(['step.words', true], ['step.lobby', false], ['step.unlockDoor', false]) };
  if (solved.report) return { kicker: 'room.suite', title: 'goal.key', steps: steps(['step.takeKey', false], ['step.stairwell', false], ['step.enterDispatch', false]) };
  const { briefing: b, sorting: m, submission } = useSession.getState().state!;
  if (solved.sorting) return place === 'suite' || b ? { kicker: 'room.suite', title: 'goal.briefing', steps: steps(['step.pile', Boolean(b)], ['step.results', Boolean(b?.ready)], ['step.file', false]) } : { kicker: 'room.sorting', title: 'goal.suite', steps: steps(['step.release', true], ['step.enter', false]) };
  if (solved.robot) return place === 'sorting' || m ? { kicker: 'room.sorting', title: 'goal.sorting', steps: steps(['step.console', mode === 'sorter' || Boolean(m?.attempts)], ['step.teach', Boolean(m?.attempts)], ['step.release', false]) } : { kicker: 'room.meeting', title: 'goal.enterSorting', steps: steps(['step.courses', true], ['step.enterSorting', false]) };
  if (solved.door) return { kicker: 'room.meeting', title: 'goal.robot', steps: steps(['step.prompt', Boolean(submission)], ['step.courses', false]) };
  if (!solved.unlock) return { kicker: 'room.office', title: 'goal.unlock', steps: steps(['step.water', true], ['step.voicemail', solved.voicemail], ['step.computer', false]) };
  return { kicker: 'room.office', title: solved.badge && !solved.badgePicked ? 'goal.pickup' : solved.pin && solved.badge ? 'goal.meeting' : 'goal.ai', steps: [['step.pin', solved.pin ? 'done' : 'now'], ['step.pass', solved.badge ? 'done' : 'now'], ...(solved.badge && !solved.badgePicked ? [['step.pickup', 'now'] as Goal['steps'][number]] : []), ['step.keypad', solved.pin && solved.badgePicked ? 'now' : 'todo']] };
}
