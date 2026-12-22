import { bakedUrl } from './engine/baked';
import { embedded } from './session';
import { useSettings } from './settings';
import { handheld } from './ui/device';

export type Piece = 'title' | 'calm' | 'work' | 'tense' | 'after';
export type Ui = 'move' | 'press' | 'back' | 'on' | 'off' | 'open' | 'close' | 'send' | 'receive' | 'good' | 'bad' | 'place' | 'start' | 'type';
/** `takes`: start and length in seconds. `loud` and `small`: LUFS on headphones and on the speaker of a phone. */
export interface Cue { file: string; loop: boolean; takes: [number, number][]; loud: number; small: number }

let table: Promise<Record<string, Cue>> | undefined;
export const cues = () => (table ??= fetch(bakedUrl('sounds.json')).then((r) => r.json() as Promise<Record<string, Cue>>).catch((e) => { table = undefined; throw e; }));
/** Decodes a file, which needs no click. A lower `rate` saves memory. */
export const decode = async (file: string, rate: number) => new OfflineAudioContext(1, 1, rate).decodeAudioData(await (await fetch(bakedUrl(`${file}.webm`))).arrayBuffer());

/** The table calls the sounds of the menus uiPress, uiBack and so on. */
export const cueOf = (name: Ui) => (name === 'type' ? name : `ui${name[0].toUpperCase()}${name.slice(1)}`);
/** These are never swallowed by the click before them. */
const OUTCOMES: Ui[] = ['good', 'bad', 'start', 'receive'];
/** These moods have more than one piece. They take turns. */
const PIECES: Partial<Record<Piece, string[]>> = { calm: ['calm', 'calm2'], work: ['work', 'work2'] };
/** Between two pieces the room is heard alone for a while. */
const REST = [20, 45], FADE = 4;

/** What is heard close to the ear and goes on while the game rests: menus, pages and music. A page inside of the game uses the player of the game. */
export class Near {
  #ctx?: AudioContext;
  #ui?: GainNode;
  #music?: GainNode;
  #cues?: Record<string, Cue>;
  #sounds?: AudioBuffer;
  #last = { at: 0, take: -1 };
  #piece?: Piece;
  /** Where each mood was left, so that it goes on from there. */
  #left: Partial<Record<Piece, { turn: number; at: number }>> = {};
  #stop?: () => void;
  #quiet = false;
  #spoken = false;

  async load() { [this.#cues, this.#sounds] = await Promise.all([cues(), decode('ui', 48000)]); }

  /** Browsers allow audio only after a click or a key. */
  wake() {
    if (this.#ctx) { if (!document.hidden) void this.#ctx.resume(); return; }
    const ctx = (this.#ctx = new AudioContext({ latencyHint: 'interactive' }));
    this.#ui = ctx.createGain();
    this.#music = ctx.createGain();
    this.#ui.connect(ctx.destination);
    this.#music.connect(ctx.destination);
    this.#levels();
    useSettings.subscribe(() => this.#levels());
    document.addEventListener('visibilitychange', () => void (document.hidden ? ctx.suspend() : ctx.resume()));
  }
  #levels() {
    const { volume, music } = useSettings.getState(), t = this.#ctx!.currentTime;
    this.#ui!.gain.setTargetAtTime(volume * 1.4, t, 0.03);
    this.#music!.gain.setTargetAtTime(volume * 1.4 * music * (this.#quiet ? 0.55 : 1) * (this.#spoken ? 0.4 : 1), t, 0.35);
    this.#begin();
  }

  ui(name: Ui, gain = 1) {
    const cue = this.#cues?.[cueOf(name)], ctx = this.#ctx, now = performance.now();
    if (!cue || !this.#sounds || !ctx || (now - this.#last.at < 50 && !OUTCOMES.includes(name))) return;
    let take = Math.floor(Math.random() * cue.takes.length);
    if (cue.takes.length > 1 && take === this.#last.take) take = (take + 1) % cue.takes.length;
    this.#last = { at: now, take };
    const src = ctx.createBufferSource(), level = ctx.createGain();
    src.buffer = this.#sounds;
    level.gain.value = gain;
    src.connect(level).connect(this.#ui!);
    src.start(0, ...cue.takes[take]);
  }

  /** Goes over to another piece, or to none. */
  music(piece?: Piece) {
    if (piece === this.#piece) return;
    this.#piece = piece;
    this.#stop?.();
    this.#stop = undefined;
    this.#begin();
  }
  /** In a pause the music steps back. */
  quiet(on: boolean) { this.#quiet = on; if (this.#ctx) this.#levels(); }
  /** While somebody speaks, too. */
  spoken(on: boolean) { this.#spoken = on; if (this.#ctx) this.#levels(); }

  /** Nothing is downloaded for somebody who does not want to hear it. */
  #begin() {
    const ctx = this.#ctx, piece = this.#piece, { volume, music } = useSettings.getState();
    if (!ctx || !piece || this.#stop || !volume || !music) return;
    const left = (this.#left[piece] ??= { turn: 0, at: 0 }), list = PIECES[piece] ?? [piece];
    let over = false, rest: ReturnType<typeof setTimeout> | undefined, leave = () => {};
    this.#stop = () => { over = true; clearTimeout(rest); leave(); };
    const play = async () => {
      const name = list[left.turn % list.length], [table, buffer] = await Promise.all([cues(), decode(`music.${name}`, handheld ? 24000 : 48000)]);
      if (over) return;
      const src = ctx.createBufferSource(), level = ctx.createGain(), [start, length] = table[name].takes[0], from = left.at, t = ctx.currentTime;
      src.buffer = buffer;
      if (from) { level.gain.setValueAtTime(0, t); level.gain.linearRampToValueAtTime(1, t + FADE); }
      src.connect(level).connect(this.#music!);
      src.start(t, start + from, length - from);
      leave = () => { const now = ctx.currentTime; left.at = from + now - t; level.gain.cancelScheduledValues(now); level.gain.setTargetAtTime(0, now, FADE / 4); src.stop(now + FADE); };
      src.onended = () => {
        if (over) return;
        leave = () => {};
        Object.assign(left, { turn: left.turn + 1, at: 0 });
        rest = setTimeout(begin, (REST[0] + Math.random() * (REST[1] - REST[0])) * 1000);
      };
    };
    const begin = () => void play().catch(() => { if (!over) this.#stop = undefined; });
    begin();
  }
}
declare global { interface Window { near?: Near } }
export const near: Near = (embedded && window.parent.near) || (window.near = new Near());

const CONTROLS = 'button, a[href], summary, select, input[type="checkbox"], input[type="radio"]';
/** The answer of a control to a click, before it has changed anything. `data-sound` names another one, or none when it is empty. */
export function soundOf(el: HTMLElement): Ui | undefined {
  const { sound, act } = el.dataset;
  if (sound !== undefined) return (sound || undefined) as Ui | undefined;
  if (el.getAttribute('role') === 'switch') return el.getAttribute('aria-checked') === 'true' ? 'off' : 'on';
  if ((el as HTMLInputElement).type === 'checkbox') return (el as HTMLInputElement).checked ? 'on' : 'off';
  if (el.getAttribute('aria-expanded')) return el.getAttribute('aria-expanded') === 'true' ? 'close' : 'open';
  return act === 'back' || act === 'resume' ? 'back' : act === 'continue' || act === 'new' || act === 'chapter' ? 'start' : 'press';
}
/** Lets every control be heard, in the whole document or only inside of `within`. */
export function answer(within?: string) {
  const find = (e: Event) => { const el = e.target instanceof Element && (!within || e.target.closest(within)) ? e.target.closest<HTMLElement>(CONTROLS) : null; return el?.matches(':disabled') ? null : el; };
  let over = '', keys = false;
  const move = (el: HTMLElement | null) => { const name = el ? el.dataset.id ?? el.textContent! : ''; if (name && name !== over) near.ui('move'); over = name; };
  const on = <K extends keyof DocumentEventMap>(type: K, run: (e: DocumentEventMap[K]) => void) => document.addEventListener(type, run, true);
  on('pointerdown', () => { keys = false; near.wake(); });
  on('keydown', (e) => {
    keys = true;
    near.wake();
    if (!within && !e.repeat && e.target instanceof Element && e.target.matches('input:not([type="checkbox"], [type="radio"], [type="range"]), textarea')) near.ui('type');
  });
  on('click', (e) => { const el = find(e), name = el && soundOf(el); if (name) near.ui(name); });
  on('pointerover', (e) => { if (e.pointerType === 'mouse') move(find(e)); });
  on('focusin', (e) => { if (keys) move(find(e)); });
  on('input', (e) => { if ((e.target as HTMLInputElement).type === 'range') near.ui('move'); });
  void near.load().catch(() => {});
}
