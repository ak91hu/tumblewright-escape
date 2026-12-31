import * as THREE from 'three/webgpu';
import { Hud, type Marker, type Notice } from '@tumblewright/hud';
import type { State } from '../api';
import { CANTEEN, DISPATCH, ENTRANCE, FIRE_DOOR, LOBBY_EXIT, SORTING_DOOR, STUDIO, SUITE_DOOR, toWorld, WELL, type V3 } from '@tumblewright/scene';
import { parts, SIGNS, t, time, type Key } from '../i18n';
import { send, serverNow, useSession } from '../session';
import { useSettings } from '../settings';
import { elapsed } from '../elapsed';
import { VOICEMAIL, type Director } from './director';
import { sound } from './audio';
import { station } from './station';
import { game, goal, useGame } from './store';
import { buttons, PAGES, type Touch } from './touch';
import { handheld, useDevice } from '../ui/device';

interface Beacon { label: string; at: V3; compass: boolean; tone?: Marker['tone'] }

/** Where to go next. Markers name a door or a device; the compass only shows the area to search. */
export function beacon(d: Director): Beacon | undefined {
  const { solved } = useSession.getState().state!, { place, hasKey, unlockedEntrance } = game(), a = d.world.stages.get('office')!.anchors, back = ([x, y, z]: V3): V3 => [x, -z, y];
  if (place === 'prologue') return { label: t('mark.door'), at: [FIRE_DOOR.x, WELL.y1, 1.78], compass: false };
  if (place === 'street') return undefined;
  if (place === 'lobby') return unlockedEntrance ? { label: t('mark.out'), at: [ENTRANCE.x + 3.4, ENTRANCE.y, 1.7], compass: false } : { label: t('mark.exit'), at: back([-1.2, 1.7, 4]), compass: false };
  if (hasKey) {
    const floors = { dispatch: DISPATCH, studio: STUDIO, canteen: CANTEEN }, next = !solved.dispatch ? 'dispatch' : !solved.studio ? 'studio' : 'canteen', anchors = d.world.stages.get(next)?.anchors;
    if (place === 'canteen' && solved.canteen) return { label: t('mark.lobby'), at: [LOBBY_EXIT.x, LOBBY_EXIT.y, CANTEEN.z + 1.7], compass: false };
    if (place === next && anchors) return { label: t(({ dispatch: 'mark.desk5', studio: 'mark.press', canteen: 'mark.till' } as const)[next]), at: back(anchors.console), compass: false };
    if (place === 'stairs') return { label: t(`mark.${next}`), at: [FIRE_DOOR.x, FIRE_DOOR.y, floors[next].z + 1.7], compass: false };
    // Out of a solved room first.
    if (place === 'dispatch' || place === 'studio' || place === 'canteen') return { label: t('mark.stairs'), at: [FIRE_DOOR.x, FIRE_DOOR.y, floors[place].z + 1.7], compass: false };
  }
  if (hasKey) return { label: t('mark.stairs'), at: [FIRE_DOOR.x, FIRE_DOOR.y, 1.7], compass: true };
  if (solved.robot && !solved.sorting) {
    const sorting = d.world.stages.get('sorting')?.anchors;
    return place === 'sorting' && sorting ? { label: t('mark.console'), at: back(sorting.sorter), compass: false } : { label: t('mark.sorting'), at: [SORTING_DOOR.x, SORTING_DOOR.y + 0.5, 1.6], compass: place !== 'meeting' };
  }
  if (solved.sorting) {
    const suite = d.world.stages.get('suite')?.anchors;
    if (place !== 'suite' || !suite) return { label: t('mark.suite'), at: [SUITE_DOOR.x, SUITE_DOOR.y + 0.5, 1.6], compass: place !== 'sorting' };
    return solved.report ? { label: t('mark.safe'), at: back(suite.safe), compass: false } : { label: t('mark.desk'), at: back(suite.briefing), compass: false };
  }
  if (solved.door) return { label: t('mark.display'), at: back(a.tv), compass: place !== 'meeting' };
  if (!solved.voicemail) return { label: t('mark.phone'), at: back(a.phone), compass: false, tone: 'signal' };
  if (!solved.unlock) return { label: t('mark.windowDesks'), at: [3.4, -2.6, 1], compass: true };
  if (solved.badge && !solved.badgePicked) return { label: t('mark.printer'), at: back(a.printer), compass: false };
  if (solved.pin && solved.badgePicked) return { label: t('mark.meeting2'), at: back(a.keypad), compass: false };
  return { label: t('mark.computer'), at: [5, -1.8, 1.1], compass: true };
}

/** What ends each room, and the names of the rooms. */
const ROOMS = ['door', 'robot', 'sorting', 'report', 'dispatch', 'studio', 'canteen'] as const, PLACE = ['office', 'meeting', 'sorting', 'suite', 'dispatch', 'studio', 'canteen'] as const;
/** After so many seconds without progress the display reminds of the hints. */
const PATIENCE = 240;
/** What changes when the player gets on. */
const steady = (s: State) => [s.solved, s.hintsOpened, s.submission?.at, s.sorting?.attempts, s.briefing?.parts, s.dispatch?.attempts, s.studio?.commissions.map((c) => c.prints), s.canteen?.cards.map((c) => c.tries)];

/** The heads-up display of the game: reads the stores and the director once per frame. */
export class Overlay {
  hud: Hud;
  touch?: Touch;
  #d?: Director;
  #noteSeen = false;

  constructor(host: HTMLElement) {
    this.hud = new Hud(host);
    this.hud.winds = parts('hud.winds');
    this.hud.visible = false;
    this.hud.onCode = async (pin) => {
      const known = useSession.getState().state!.solved.pin, r = await send<{ pinOk: boolean; badgeOk: boolean; locked: boolean }>('/door', { pin, check: true }).catch(() => undefined);
      if (!r) return t('ws.codeFailed');
      if (r.pinOk) { sound.ok(); if (!known) this.item('pin'); } else sound.bad();
      return t(r.locked ? 'say.doorWaitShort' : r.pinOk ? 'ws.codeOkGame' : 'ws.codeBad');
    };
    useGame.subscribe((g, before) => { if (g.mode === 'note' && before.mode !== 'note') this.#evidence(); });
  }
  attach(d: Director) {
    this.#d = d;
    d.onItem = (item) => this.item(item);
    const link = () => { d.prologue.feedback = (k) => this.hud.rhythmFeedback(k); };
    d.onPrologue = link;
    link();
  }
  item(item: 'pass' | 'key' | 'pin') {
    sound.item();
    if (item === 'pass') this.#tell({ kicker: t('got.item'), title: t('item.pass'), detail: t('item.passDetail'), icon: 'badge' });
    if (item === 'key') this.#tell({ kicker: t('got.item'), title: t('item.key'), detail: t('item.keyDetail'), icon: 'key' });
    if (item === 'pin') this.#tell({ kicker: t('got.case'), title: t('item.pin'), detail: t('item.pinDetail'), icon: 'lock' });
  }
  #evidence() {
    const id = `tw-note-${useSession.getState().state!.createdAt}`;
    if (this.#noteSeen || localStorage.getItem(id)) return;
    this.#noteSeen = true;
    localStorage.setItem(id, '1');
    this.#tell({ kicker: t('got.case'), title: t('evidence.noteTitle'), icon: 'note' });
  }

  #notices: Notice[] = [];
  #shownUntil = 0;
  /** Cards wait for each other: a room that is done and the key that lies in it are both read. */
  #tell(n: Notice) { this.#notices.push(n); }
  #before?: State;
  /** Seconds without any progress, and until the next reminder may come. */
  #idle = 0;
  #at = performance.now();
  /** Says that a room is done, and reminds of the hints when nothing has moved for a while. */
  #progress(state: State, free: boolean) {
    const now = performance.now(), dt = Math.min(1, (now - this.#at) / 1000), before = this.#before;
    this.#at = now;
    if (free && this.#notices.length && now > this.#shownUntil) { this.hud.notice(this.#notices.shift()!, 4400); this.#shownUntil = now + 4700; }
    if (state === before) { if (free) this.#idle += dt; } else {
      this.#before = state;
      if (before?.createdAt === state.createdAt) for (const [i, room] of ROOMS.entries()) if (state.solved[room] && !before.solved[room]) {
        const { parts: p, studio, canteen } = state, n = i + 1, spent = time(p[`chapter${n}` as keyof typeof p], true), stars = room === 'studio' ? [studio!.stars, studio!.total * 3] : room === 'canteen' ? [canteen!.stars, canteen!.total * 3] : room === 'dispatch' ? [state.dispatch!.stars, 3] : undefined;
        this.#tell({ kicker: t('hud.roomDone', { n, total: ROOMS.length }), title: t(`chapter.${PLACE[i]}`), detail: stars ? t('hud.roomStars', { t: spent, n: stars[0], total: stars[1] }) : spent, icon: stars ? 'star' : 'check' });
      }
      if (!before || JSON.stringify(steady(before)) !== JSON.stringify(steady(state))) this.#idle = 0;
    }
    if (this.#idle < PATIENCE) return;
    this.#idle = -60;
    this.#tell({ kicker: t('pip.title'), title: t('hud.stuck'), detail: t('hud.stuckDetail'), icon: 'chat' });
  }

  #project(at: V3): { x: number; y: number; behind: boolean } {
    const d = this.#d!, v = new THREE.Vector3(...toWorld(at)), local = v.clone().applyMatrix4(d.camera!.matrixWorldInverse);
    v.project(d.camera!);
    return { x: ((v.x + 1) / 2) * d.width, y: ((1 - v.y) / 2) * d.height, behind: local.z > 0 };
  }

  update() {
    const d = this.#d, { hud } = this, g = game(), state = useSession.getState().state;
    hud.visible = Boolean(d && state && g.started && !g.menu && !g.fade);
    if (!d?.camera || !state || !g.started || g.menu) return;
    const { touch } = useDevice.getState();
    hud.touch = touch;
    const { mode, place } = g, prologue = place === 'prologue', cinema = mode === 'cutscene', free = mode === 'walk' || mode === 'rest', open = free || mode === 'float' || mode === 'swim' || mode === 'push';
    const p = d.prologue, clock = time(elapsed(state, serverNow()), true);
    this.#progress(state, free && !prologue);
    const now = goal();
    hud.objective(open || mode === 'watch' || mode === 'line' || mode === 'tubes' || mode === 'press' || mode === 'flap' || mode === 'keypad' ? { kicker: t(now.kicker), title: t(now.title), steps: now.steps.map(([k, s]) => ({ text: t(k), state: s })) } : undefined);
    const call = place === 'suite' && open && !state.solved.report ? state.briefing : undefined, left = call ? (call.deadline - serverNow()) / 1000 : 0;
    if (call) hud.elapsed(t(left < 0 ? 'bf.callRuns' : 'bf.callIn'), left < 0 ? t('bf.late') : time(left, true)); else hud.elapsed(prologue && !cinema ? t('jr.elapsed') : undefined, clock);
    hud.breath(prologue && !cinema ? { label: t(p.low ? 'hud.breathLow' : 'hud.breath'), value: p.breath, bpm: p.bpm, water: t('hud.water'), low: p.low } : undefined);
    hud.alert(prologue && !cinema && p.low ? 1 - p.breath / 30 : 0);
    const hold = useSettings.getState().rhythmHold;
    hud.rhythm(mode === 'float' ? { label: t('hud.afloat'), hint: t(hold ? 'hud.holdBeat' : 'hud.tapBeat'), key: t('key.space'), streak: Math.floor(p.hits / 2), hold } : undefined, p.beat);
    hud.hold(mode === 'push' ? { key: 'E', kicker: t('hud.hold'), label: t('act.push'), detail: t('act.pushDetail'), versus: [t('hud.you'), t('hud.waterSide')] } : undefined, p.push);
    if (mode === 'push') {
      const c = [[-0.4, 1.08], [0.46, 1.08], [-0.4, 0.86], [0.46, 0.86]].map(([x, z]) => this.#project([FIRE_DOOR.x + x, FIRE_DOOR.y - 0.2, z])), xs = c.map((q) => q.x), ys = c.map((q) => q.y), x = Math.min(...xs), y = Math.min(...ys);
      hud.brackets({ x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y });
    } else if (mode === 'seat' && !state.solved.unlock && !handheld) {
      const s = 0.052, c = this.#project([5.28 - s, -1.6856, 1.13 + s]), e = this.#project([5.28 + s, -1.6856, 1.13 - s]);
      hud.brackets({ x: c.x, y: c.y, w: e.x - c.x, h: e.y - c.y });
    } else hud.brackets();
    hud.bars(cinema ? { left: t('hud.prologueDone'), time: time(state.parts.prologue, true), key: t('key.space'), skip: t('hud.skip') } : undefined, p.skip);
    hud.chapter(cinema && p.burst > 3.2 ? { kicker: t('chapter.one'), title: t('chapter.office'), detail: t('chapter.officeDetail') } : undefined);
    hud.subtitle(g.subtitle);
    hud.voicemail(g.voicemail >= 0 && open ? { kicker: `${t('vm.title')} · ${time(g.voicemail)} / ${time(VOICEMAIL)}`, name: t('sign.name') } : undefined, g.voicemail / VOICEMAIL);

    // Direction: a marker in the world, or the compass for a wider area.
    const b = open ? beacon(d) : undefined, eye = d.camera.position, distance = b ? Math.hypot(b.at[0] - eye.x, b.at[1] + eye.z) : 0, metres = t('hud.metres', { n: Math.max(1, Math.round(distance)) });
    if (b && !b.compass && distance > 1.4 && mode !== 'push') {
      const q = this.#project(b.at), m = 60, inside = !q.behind && q.x > m && q.x < d.width - m && q.y > m && q.y < d.height - m;
      const x = q.behind ? (q.x < d.width / 2 ? d.width - m : m) : Math.min(d.width - m, Math.max(m, q.x));
      hud.markers([{ id: 'goal', label: b.label, distance: metres, tone: b.tone ?? 'brass', x, y: q.behind ? d.height * 0.5 : Math.min(d.height - m * 2, Math.max(m * 2, q.y)), edge: !inside }]);
    } else hud.markers([]);
    if (free && !prologue && place !== 'street') {
      const look = d.camera.getWorldDirection(new THREE.Vector3()), deg = (x: number, north: number) => (Math.atan2(x, north) * 180) / Math.PI;
      hud.compass(deg(look.x, -look.z), b?.compass && distance > 1.8 ? { label: b.label, distance: metres, bearing: deg(b.at[0] - eye.x, b.at[1] + eye.z) } : undefined);
    } else hud.compass();

    hud.reticle(free && (g.pointer || touch));
    hud.prompts(open ? g.prompts.map((x) => ({ key: x.key, label: t(x.label), detail: x.detail && t(x.detail) })) : []);
    const items = Number(state.solved.pin) + Number(state.solved.badgePicked) + Number(g.hasKey);
    hud.chips(free && !prologue && place !== 'street' ? [...(g.soaked > 0 ? [{ icon: 'drop' as const, text: t('hud.soaked'), tone: 'signal' as const }] : []), { icon: 'badge', text: t('hud.items', { n: items }) }] : [], g.soaked > 0 ? t('hud.soakedDetail', { n: Math.ceil(g.soaked / 60) }) : '');
    const toggle = useSettings.getState().holdMode === 'toggle';
    const guide = b && mode === 'walk' && (distance > 2.5 || Math.abs(b.at[2] - eye.y) > 2) ? b.label : '';
    hud.buttons(touch ? buttons({ mode, guide: Boolean(guide), replay: state.solved.voicemail && place !== 'street', locked: !state.solved.unlock, holds: hold }).map((x) => ({ ...x, label: t(x.label, { place: guide }) })) : []);
    if (touch) hud.keys([]);
    else if (mode === 'float') hud.keys([[['Esc'], t('menu.pause')]]);
    else if (mode === 'swim') hud.keys([[['W', 'A', 'S', 'D'], t('keys.swim')], [['Shift'], t('keys.stroke')]]);
    else if (mode === 'push') hud.keys([[['E'], t(toggle ? 'keys.pushToggle' : 'keys.push')], [[t('key.space')], t('keys.kick')]]);
    else if (free) hud.keys([[['Tab'], t('jr.title')], [['H'], t('pip.title')], ...(guide ? [[['F'], t('keys.go', { place: guide })] as [string[], string]] : []), ...(state.solved.voicemail && place !== 'street' ? [[['V'], t('keys.replay')] as [string[], string]] : []), ...(g.prompts.length ? [] : [[['E'], t('keys.interact')] as [string[], string]])]);
    else if (mode === 'note' || mode === 'zoom') hud.keys([[['Q'], t('menu.back')], [['Scroll'], t('keys.zoom')], [['Drag'], t('keys.look')]]);
    else if (mode === 'seat') hud.keys([[['Esc'], t('act.stand')], ...(state.solved.unlock ? [] : [[['Q'], t('act.note')] as [string[], string]])]);
    else if (mode === 'desk') hud.keys([[['Esc'], t('act.stand')]]);
    else if (mode === 'keypad' || PAGES.includes(mode)) hud.keys([[['Esc'], t('keypad.back')]]);
    else if (mode === 'watch' || mode === 'line' || mode === 'tubes' || mode === 'press' || mode === 'flap') hud.keys([[['Esc'], t('hud.skipRun')]]);
    else hud.keys([]);

    hud.station(mode === 'seat' && !handheld ? station(this.#route(d), state.solved) : undefined);
    hud.inspect(mode === 'note' ? { kicker: t('inspect.evidence', { n: '01' }), title: t('inspect.note'), text: t('inspect.noteText'), transcript: [t('inspect.transcript'), SIGNS.transcript(state.note)], icon: 'note' } : mode === 'zoom' && g.inspected === 'decoy' ? { kicker: t('inspect.look'), title: t('inspect.decoy'), text: t('inspect.decoyText'), icon: 'note' } : mode === 'zoom' && g.inspected === 'found' ? { kicker: t('got.document'), title: t(`found.${g.reading}` as Key), text: t(`found.${g.reading}Text` as Key), icon: 'note' } : undefined);
    const pill = g.watching ? g.watching : touch ? (this.touch?.known ? undefined : mode === 'swim' ? t('phone.swim') : mode === 'walk' ? t('phone.look') : undefined) : free && !g.pointer ? t('hud.lookAround') : mode === 'seat' && !state.solved.unlock ? t('ws.typePassword') : undefined;
    hud.pill(pill, g.watching ? 'robot' : mode === 'seat' ? 'keyboard' : 'eye');
  }
  #route(d: Director) { try { return (d.screens.monitor as HTMLIFrameElement | null)?.contentWindow?.location.pathname ?? ''; } catch { return ''; } }
}
