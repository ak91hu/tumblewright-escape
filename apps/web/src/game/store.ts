import { create } from 'zustand';
import { t, type Key } from '../i18n';
import { useSession } from '../session';
import { useSettings } from '../settings';
import { sound } from './audio';

/**
 * float, swim, push, cutscene: the prologue. walk: free movement. rest: sitting on a sofa. The other modes fix the
 * camera on one object.
 */
export type Mode = 'float' | 'swim' | 'push' | 'cutscene' | 'walk' | 'rest' | 'seat' | 'note' | 'tv' | 'watch' | 'keypad' | 'zoom' | 'sorter' | 'line' | 'desk' | 'board' | 'reveal';
export type Place = 'prologue' | 'office' | 'meeting' | 'sorting' | 'suite' | 'stairs' | 'lobby' | 'street';
export type Menu = '' | 'title' | 'pause' | 'settings' | 'chapters' | 'credits' | 'casefile' | 'end';
export interface Prompt { key: 'E' | 'Q'; label: Key; detail?: Key }

interface GameStore {
  ready: boolean; started: boolean; error: string;
  mode: Mode; place: Place; menu: Menu; pointer: boolean;
  prompts: Prompt[]; subtitle?: { who?: string; text: string }; fade: number; hasKey: boolean; watching: string; unlockedEntrance: boolean;
  /** Seconds of wet clothes that remain. */
  soaked: number;
  /** Seconds since the voicemail started; negative when it is not playing. */
  voicemail: number;
  inspected?: 'note' | 'decoy' | 'object';
}
export const useGame = create<GameStore>()(() => ({
  ready: false, started: false, error: '', mode: 'walk', place: 'office', menu: 'title', pointer: false,
  prompts: [], fade: 0, hasKey: false, watching: '', unlockedEntrance: false, soaked: 0, voicemail: -1,
}));
export const game = useGame.getState;
export const set = useGame.setState;

let timer: ReturnType<typeof setTimeout>;
const queue: Key[] = [];
/** Shows subtitles one after the other: "Speaker|Text", or "|[sound]" for captions. */
export function say(...keys: Key[]) {
  queue.length = 0;
  queue.push(...keys);
  next();
}
function next() {
  clearTimeout(timer);
  const key = queue.shift();
  if (!key) { set({ subtitle: undefined }); return; }
  const [who, text] = t(key).split('|');
  set({ subtitle: { who: useSettings.getState().speakers && who ? who : undefined, text } });
  if (who.startsWith('Kate')) sound.speak(text, 'kate');
  if (who === 'Robot') sound.speak(text, 'robot');
  if (who.startsWith('Director') || who === 'Board line') sound.speak(text, 'director');
  timer = setTimeout(next, 1800 + text.length * 62);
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
  if (place === 'lobby') return { kicker: 'room.lobby', title: unlockedEntrance ? 'goal.out' : 'goal.exit', steps: steps(['step.down', true], ['step.unlockDoor', unlockedEntrance], ['step.outside', false]) };
  if (solved.report) return { kicker: place === 'stairs' ? 'room.stairs' : 'room.suite', title: hasKey ? 'goal.follow' : 'goal.key', steps: steps(['step.takeKey', hasKey], ['step.stairwell', place === 'stairs'], ['step.down', false]) };
  const { briefing: b, sorting: m, submission } = useSession.getState().state!;
  if (solved.sorting) return place === 'suite' || b ? { kicker: 'room.suite', title: 'goal.briefing', steps: steps(['step.pile', Boolean(b)], ['step.results', Boolean(b?.ready)], ['step.file', false]) } : { kicker: 'room.sorting', title: 'goal.suite', steps: steps(['step.release', true], ['step.enter', false]) };
  if (solved.robot) return place === 'sorting' || m ? { kicker: 'room.sorting', title: 'goal.sorting', steps: steps(['step.console', mode === 'sorter' || Boolean(m?.attempts)], ['step.teach', Boolean(m?.attempts)], ['step.release', false]) } : { kicker: 'room.meeting', title: 'goal.enterSorting', steps: steps(['step.courses', true], ['step.enterSorting', false]) };
  if (solved.door) return { kicker: 'room.meeting', title: 'goal.robot', steps: steps(['step.prompt', Boolean(submission)], ['step.courses', false]) };
  if (!solved.unlock) return { kicker: 'room.office', title: 'goal.unlock', steps: steps(['step.water', true], ['step.voicemail', solved.voicemail], ['step.computer', false]) };
  return { kicker: 'room.office', title: solved.badge && !solved.badgePicked ? 'goal.pickup' : solved.pin && solved.badge ? 'goal.meeting' : 'goal.ai', steps: [['step.pin', solved.pin ? 'done' : 'now'], ['step.pass', solved.badge ? 'done' : 'now'], ...(solved.badge && !solved.badgePicked ? [['step.pickup', 'now'] as Goal['steps'][number]] : []), ['step.keypad', solved.pin && solved.badgePicked ? 'now' : 'todo']] };
}
