import { icon, type IconName } from '@tumblewright/hud';
import type { Key } from '../i18n';
import { useDevice } from '../ui/device';
import { useSettings } from '../settings';
import type { Director } from './director';
import { game, FREE, type Mode } from './store';

/** The stick in CSS pixels: rest, full walk, and the edge, where walking turns into running. */
const DEAD = 9, WALK = 40, EDGE = 58;
/** A thumb has less room than a mouse, so it turns the head further. */
const TURN = 2.6, FARTHEST = 340;
const between = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** What the fingers on the view do: the left thumb walks from wherever it lands, every other finger looks around, two of them zoom. */
export class Fingers {
  /** Once at the edge, the player runs until the thumb is lifted. */
  latch = false;
  #at = new Map<number, { x: number; y: number; way: number; since: number }>();
  #walk?: { id: number; x: number; y: number; run: boolean };

  down(id: number, x: number, y: number, width: number, walks: boolean) {
    this.#at.set(id, { x, y, way: 0, since: performance.now() });
    if (walks && !this.#walk && x < width * 0.45) this.#walk = { id, x, y, run: false };
  }
  /** Returns how far the view is dragged, and how far two fingers have moved apart. */
  move(id: number, x: number, y: number): { dx: number; dy: number; apart: number } | undefined {
    const p = this.#at.get(id), w = this.#walk;
    if (!p) return undefined;
    const dx = x - p.x, dy = y - p.y, view = [...this.#at.keys()].filter((k) => k !== w?.id), other = view.length > 1 ? this.#at.get(view.find((k) => k !== id)!) : undefined;
    const apart = other ? Math.hypot(x - other.x, y - other.y) - Math.hypot(p.x - other.x, p.y - other.y) : 0;
    Object.assign(p, { x, y, way: p.way + Math.hypot(dx, dy) });
    if (w?.id === id) {
      // The base follows a thumb that slides further than the edge.
      const far = Math.hypot(x - w.x, y - w.y), over = Math.max(0, 1 - EDGE / Math.max(far, 1));
      w.x += (x - w.x) * over; w.y += (y - w.y) * over;
      w.run = far >= EDGE - 2 || (w.run && (this.latch || far > WALK));
      return undefined;
    }
    // Two fingers zoom; only the first of them looks around.
    return id === view[0] || apart ? { dx: id === view[0] && !other ? dx : 0, dy: id === view[0] && !other ? dy : 0, apart } : undefined;
  }
  /** Returns whether it was a short tap. */
  up(id: number): boolean {
    const p = this.#at.get(id);
    this.#at.delete(id);
    if (this.#walk?.id === id) this.#walk = undefined;
    return Boolean(p && p.way < 10 && performance.now() - p.since < 300);
  }
  clear() { this.#at.clear(); this.#walk = undefined; }
  /** Base and thumb of the stick, while there is one. */
  get base() { const w = this.#walk; return w && { x: w.x, y: w.y, thumb: this.#at.get(w.id)! }; }
  get stick() {
    const w = this.#walk, p = w && this.#at.get(w.id);
    if (!w || !p) return { x: 0, z: 0, run: false };
    const dx = p.x - w.x, dy = p.y - w.y, far = Math.hypot(dx, dy), push = between((far - DEAD) / (WALK - DEAD), 0, 1) / Math.max(far, 1);
    return { x: dx * push, z: dy * push, run: w.run };
  }
}

/** Modes in which a page lies over the view. */
export const PAGES: Mode[] = ['seat', 'tv', 'sorter', 'desk', 'board', 'dispatch', 'studio', 'canteen'];
export interface TouchButton { code: string; icon: IconName; label: Key; place: 'bar' | 'main' | 'side' | 'back' }
/** The buttons that do something at this moment. What the player looks at brings its own button, and so does the door of the prologue. */
export function buttons({ mode, guide, replay, locked, holds }: { mode: Mode; guide: boolean; replay: boolean; locked: boolean; holds: boolean }): TouchButton[] {
  const list: TouchButton[] = [], add = (place: TouchButton['place'], code: string, name: IconName, label: Key) => list.push({ place, code, icon: name, label });
  if (FREE.includes(mode)) { add('bar', 'Tab', 'note', 'jr.title'); add('bar', 'KeyH', 'chat', 'pip.title'); add('bar', 'Escape', 'pause', 'menu.pause'); }
  if (mode === 'float') add('main', 'Space', 'lungs', holds ? 'hud.holdBeat' : 'phone.stroke');
  if (mode === 'push') add('main', 'Space', 'lungs', 'keys.kick');
  if (mode === 'walk' && guide) add('side', 'KeyF', 'flag', 'keys.go');
  if ((mode === 'walk' || mode === 'rest') && replay) add('side', 'KeyV', 'phone', 'keys.replay');
  if (mode === 'note' || mode === 'zoom') add('back', 'KeyQ', 'back', 'menu.back');
  if (PAGES.includes(mode)) add('back', 'Escape', 'back', mode === 'seat' || mode === 'desk' ? 'act.stand' : 'keypad.back');
  if (mode === 'seat' && locked) add('back', 'KeyQ', 'note', 'act.note');
  if (['watch', 'line', 'tubes', 'press', 'flap', 'reveal'].includes(mode)) add('main', 'Escape', 'arrow', 'phone.skip');
  return list;
}

/** Fullscreen, and the wide side of the phone up, where the browser allows both. Has to follow from a tap. */
export function immerse() {
  if (!useDevice.getState().small || document.fullscreenElement) return;
  const turn = () => (screen.orientation as ScreenOrientation & { lock?(o: string): Promise<void> }).lock?.('landscape');
  void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(turn).catch(() => {});
}

/** Connects the touchscreen with the game. Buttons act like the keys that they stand for, so there is one set of rules. */
export class Touch {
  fingers = new Fingers();
  /** Both thumbs have been used, so the hint can go. */
  known = false;
  #d: Director;
  #stick = document.createElement('div');
  #held = new Map<number, string>();
  #used = new Set<string>();

  constructor(d: Director, view: HTMLElement, hud: HTMLElement, wake: () => void, signal: AbortSignal) {
    this.#d = d;
    this.#stick.className = 's-stick';
    this.#stick.hidden = true;
    this.#stick.innerHTML = `<i></i><b>${icon('user', '1.5em')}</b>`;
    hud.append(this.#stick);
    signal.addEventListener('abort', () => this.#stick.remove());
    const finger = (f: (e: PointerEvent) => void) => (e: PointerEvent) => { if (e.pointerType === 'touch') f(e); };
    view.addEventListener('pointerdown', finger((e) => this.fingers.down(e.pointerId, e.clientX, e.clientY, innerWidth, this.#walks())), { signal });
    view.addEventListener('pointermove', finger((e) => this.#move(e)), { signal });
    const end = (e: PointerEvent) => { if (this.fingers.up(e.pointerId) && e.type === 'pointerup' && game().mode === 'walk' && !game().menu && useSettings.getState().teleport) d.teleport(); const code = this.#held.get(e.pointerId); this.#held.delete(e.pointerId); if (code) this.press(code, false); };
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, end, { signal });
    // Sound and fullscreen may only follow from a finished touch.
    addEventListener('pointerup', finger(() => wake()), { signal });
    const codeOf = (e: Event) => (e.target as Element).closest<HTMLElement>('[data-code]')?.dataset.code;
    hud.addEventListener('pointerdown', (e) => {
      const code = codeOf(e), el = e.target as Element;
      if (!code) return;
      e.preventDefault();
      // The button may be drawn anew while it is held.
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      this.#held.set(e.pointerId, code);
      this.press(code, true);
    }, { signal });
    // A screen reader only sends clicks.
    hud.addEventListener('click', (e) => { const code = codeOf(e); if (code && !e.detail) { this.press(code, true); setTimeout(() => this.press(code, false), 120); } }, { signal });
    addEventListener('contextmenu', (e) => { if (useDevice.getState().touch) e.preventDefault(); }, { signal });
  }
  #walks() { return ['walk', 'swim'].includes(game().mode); }
  press(code: string, down: boolean) { dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, cancelable: true })); }
  #move(e: PointerEvent) {
    const go = this.fingers.move(e.pointerId, e.clientX, e.clientY), { mode, menu } = game();
    if (!go || menu) return;
    if (mode === 'note' || mode === 'zoom') { this.#d.drag(go.dx * 2, go.dy * 2); if (go.apart) this.#d.wheel(go.apart * -4); }
    else if (FREE.includes(mode)) { this.#use('look'); this.#d.player.look(between(go.dx * TURN, -FARTHEST, FARTHEST), between(go.dy * TURN, -FARTHEST, FARTHEST)); }
  }
  #use(what: string) { this.#used.add(what); this.known ||= this.#used.size > 1; }
  /** Once per frame: the stick moves the player, and it is drawn where the thumb is. */
  update() {
    const { touch } = useDevice.getState(), on = touch && this.#walks() && !game().menu, { fingers } = this;
    if (!FREE.includes(game().mode) && !['note', 'zoom'].includes(game().mode)) fingers.clear();
    fingers.latch = useSettings.getState().holdMode === 'toggle';
    const stick = on ? fingers.stick : { x: 0, z: 0, run: false }, base = on ? fingers.base : undefined;
    if (stick.x || stick.z) this.#use('walk');
    this.#d.player.stick = stick;
    this.#stick.hidden = !on;
    this.#stick.className = `s-stick${base ? ' used' : ''}${stick.run ? ' run' : ''}`;
    this.#stick.style.cssText = base ? `left:${base.x.toFixed(1)}px;top:${base.y.toFixed(1)}px;bottom:auto;--x:${(base.thumb.x - base.x).toFixed(1)}px;--y:${(base.thumb.y - base.y).toFixed(1)}px` : '';
  }
}
