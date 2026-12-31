import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { icon } from '@tumblewright/hud';
import { bakedUrl } from '../engine/baked';
import { View3D } from '../engine/view';
import { t } from '../i18n';
import { qa } from '../qa';
import { near } from '../near';
import { listen, poll, refresh, serverNow, tell, useSession } from '../session';
import { useSettings } from '../settings';
import { pieceFor } from './ambience';
import { sound } from './audio';
import { Director, type Chapter } from './director';
import { Keypad } from './keypad';
import { useLoading, type Menus } from './menus';
import { beacon, Overlay } from './overlay';
import { FREE, game, PROLOGUE, set, useGame } from './store';
import { immerse, PAGES, Touch } from './touch';
import { handheld, useDevice } from '../ui/device';
import { CallHelper, Helper } from '../ui/helper';

let director: Director | undefined, overlay: Overlay, menus: Menus, keypad: Keypad, stage: HTMLDivElement | undefined, touch: Touch | undefined;
/** The game began after a reload, without a tap that could have brought sound and fullscreen. */
let asleep = false;
const lock = () => { if (!useDevice.getState().touch && FREE.includes(game().mode) && !game().menu) void Promise.resolve(stage?.requestPointerLock()).catch(() => {}); };

export function play(chapter?: Chapter) {
  if (!director) return;
  sound.start();
  sound.pause(false);
  set({ started: true, menu: '', error: '' });
  void director.spawn(chapter);
  lock();
  immerse();
}
export function resume() {
  sound.pause(false);
  set({ menu: '' });
  lock();
  immerse();
}
function pause() {
  set({ menu: 'pause' });
  sound.pause(true);
  director!.player.keys.clear();
  director!.prologue.key('KeyE', false);
}

/** Opens the chat with the guide; the game waits behind it. */
function consult() {
  director!.player.keys.clear();
  director!.prologue.key('KeyE', false);
  set({ menu: 'helper' });
  if (document.pointerLockElement) document.exitPointerLock();
}

/** Takes the keyboard back from an embedded page. */
function releaseKeyboard() { if (document.activeElement instanceof HTMLIFrameElement) { document.activeElement.blur(); window.focus(); } }

/** Keyboard and mouse of the whole game. */
function controls(d: Director, host: HTMLElement): () => void {
  const off = new AbortController(), { signal } = off, closeUp = () => ['note', 'zoom'].includes(game().mode);
  let dragging = false;
  addEventListener('keydown', (e) => {
    const g = game();
    if (g.menu) {
      if (g.menu === 'casefile' && e.code === 'Tab') { e.preventDefault(); resume(); }
      else if (e.code === 'Escape' && g.menu !== 'title' && g.menu !== 'end') { e.preventDefault(); menus.escape(); }
      return;
    }
    if (!g.started) return;
    const prologue = PROLOGUE.includes(g.mode);
    if (e.code === 'KeyH' && !e.repeat && !(e.target instanceof HTMLInputElement) && (FREE.includes(g.mode) || PAGES.includes(g.mode) || closeUp() || g.mode === 'keypad')) { e.preventDefault(); consult(); return; }
    if (e.code === 'Tab') {
      e.preventDefault();
      if (!FREE.includes(g.mode)) return;
      d.player.keys.clear();
      set({ menu: 'casefile' });
      document.exitPointerLock();
    } else if (e.code === 'Escape') {
      if (g.mode === 'watch') d.skip();
      else if (g.mode === 'line') d.skipLine();
      else if (g.mode === 'tubes') d.world.tubes!.stop();
      else if (g.mode === 'press') d.world.press!.stop();
      else if (g.mode === 'flap') d.world.flaps!.stop();
      else if (g.mode === 'reveal') d.skipReveal();
      else if (closeUp()) { d.use('Q'); lock(); }
      else if (g.mode === 'cutscene') return;
      else if (!FREE.includes(g.mode)) { d.setMode('walk'); lock(); }
      // While the pointer is locked the browser consumes Esc; then pointerlockchange opens the menu.
      else if (!document.pointerLockElement) pause();
    } else if (e.target instanceof HTMLInputElement) return;
    else if (prologue || g.mode === 'cutscene') {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) d.prologue.key(e.code, true);
      if (g.mode === 'swim') d.player.keys.add(e.code);
    } else if (e.repeat) return;
    else if (g.mode === 'reveal') { if (e.code === 'Space') d.skipReveal(); }
    else if (e.code === 'KeyE' && g.mode !== 'keypad') { d.use('E'); if (PAGES.includes(g.mode)) lock(); }
    else if (e.code === 'KeyQ') { const close = closeUp(); d.use('Q'); if (close) lock(); else if (g.mode === 'seat') d.setMode('note'); }
    else if (e.code === 'KeyV' && FREE.includes(g.mode) && useSession.getState().state!.solved.voicemail) d.playVoicemail();
    else if ((e.code === 'KeyG' || e.code === 'KeyR') && g.mode === 'walk') d.handle(e.code === 'KeyR');
    else if (e.code === 'KeyF' && g.mode === 'walk') { const b = beacon(d); if (b && !d.guide(b.at)) sound.bad(); }
    else if (g.mode === 'walk') { d.player.keys.add(e.code); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); }
  }, { signal });
  addEventListener('keyup', (e) => { d.player.keys.delete(e.code); if (PROLOGUE.includes(game().mode) || game().mode === 'cutscene') d.prologue.key(e.code, false); }, { signal });
  addEventListener('blur', () => {
    d.player.keys.clear();
    if (game().mode === 'push') d.prologue.key('KeyE', false);
    // A page that changes behind the scenes must not take the keyboard away from the walking player.
    setTimeout(() => { if (FREE.includes(game().mode) && !game().menu) releaseKeyboard(); });
  }, { signal });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement && FREE.includes(game().mode)) d.player.look(e.movementX, e.movementY);
    else if (dragging && closeUp()) d.drag(e.movementX, e.movementY);
  }, { signal });
  addEventListener('mouseup', () => { dragging = false; }, { signal });
  addEventListener('wheel', (e) => { if (closeUp()) d.wheel(e.deltaY); }, { signal, passive: true });
  document.addEventListener('pointerlockchange', () => {
    const pointer = Boolean(document.pointerLockElement), g = game();
    set({ pointer });
    if (!pointer && g.started && !g.menu && !g.fade && FREE.includes(g.mode)) pause();
  }, { signal });
  host.addEventListener('mousedown', (e) => {
    const g = game();
    if (!g.started || g.menu) return;
    if (closeUp()) { dragging = true; return; }
    if (!FREE.includes(g.mode)) return;
    if (!document.pointerLockElement) lock();
    else if (e.button === 2) d.use('Q');
    else if (g.mode === 'walk' && (d.things.held || (d.things.target && !useSettings.getState().teleport))) d.handle(Boolean(d.things.held));
    else if (useSettings.getState().teleport && g.mode === 'walk') d.teleport();
  }, { signal });
  host.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  overlay.touch = touch = new Touch(d, host, overlay.hud.root, () => { if (!game().started || game().menu) return; sound.pause(false); if (asleep) { asleep = false; immerse(); } }, signal);
  // A call or another app: the game waits. A mouse player leaves the pointer lock, which does the same.
  document.addEventListener('visibilitychange', () => {
    const g = game();
    if (!useDevice.getState().touch || !g.started || g.menu) return;
    if (document.hidden && FREE.includes(g.mode)) pause(); else sound.pause(document.hidden);
  }, { signal });
  return () => off.abort();
}

function Game() {
  const { ready, mode, fade, started, menu } = useGame(), { small, upright } = useDevice(), [stay, setStay] = useState(false), [covered, setCovered] = useState(false), state = useSession((s) => s.state!), [notes, setNotes] = useState<{ note: string; standup: string }>();
  const host = useRef<HTMLDivElement>(null), monitor = useRef<HTMLIFrameElement>(null), tv = useRef<HTMLIFrameElement>(null), sorter = useRef<HTMLIFrameElement>(null), desk = useRef<HTMLIFrameElement>(null), board = useRef<HTMLIFrameElement>(null), dispatch = useRef<HTMLIFrameElement>(null), studio = useRef<HTMLIFrameElement>(null), canteen = useRef<HTMLIFrameElement>(null), opened = useRef({ seat: false, tv: false, sorter: false, desk: false, board: false, dispatch: false, studio: false, canteen: false });
  if (mode === 'seat') opened.current.seat = true;
  if (mode === 'tv') opened.current.tv = true;
  if (mode === 'sorter') opened.current.sorter = true;
  if (mode === 'desk') opened.current.desk = true;
  if (mode === 'dispatch') opened.current.dispatch = true;
  if (mode === 'studio') opened.current.studio = true;
  if (mode === 'canteen') opened.current.canteen = true;
  // The comparison is ready when the papers have landed.
  if ((mode === 'reveal' && state.solved.report) || mode === 'board') opened.current.board = true;

  const layer = handheld ? 'layer' : '';
  // On a phone a page fills the screen; as soon as it does, the room behind it is no longer drawn.
  const page = handheld && PAGES.includes(mode) && !menu, turn = small && upright && started && !menu && !stay && !page;
  useEffect(() => { if (!page) { setCovered(false); return; } const id = setTimeout(() => setCovered(true), 900); return () => clearTimeout(id); }, [page]);
  // A phone has no memory to spare for the pages of rooms that are done.
  if (handheld) { const { solved: s } = state, o = opened.current; if (mode === 'walk') { if (s.door) o.seat = false; if (s.robot) o.tv = false; if (s.sorting) o.sorter = false; if (s.report) o.desk = false; if (s.dispatch) o.dispatch = false; if (s.studio) o.studio = false; if (s.canteen) o.canteen = false; } }

  useEffect(() => { director?.stateChanged(); }, [JSON.stringify([state.solved, state.hints.robot.texts.length, state.submission?.at, state.sorting?.startedAt, state.sorting?.attempts, state.briefing?.parts, state.briefing?.filedAt, state.dispatch?.attempts, state.studio?.commissions.map((c) => c.done), state.canteen?.cards.map((c) => c.tries)])]);
  useEffect(() => {
    if (!ready) return;
    stage = host.current!;
    const d = director!, stop = controls(d, host.current!), stopMessages = listen((m) => {
      if (m.type === 'tw:leave') { d.setMode('walk'); if (m.payload === 'e') lock(); }
      else if (m.type === 'tw:note') d.setMode('note');
      else if (m.type === 'tw:progress') void refresh();
      else if (m.type === 'tw:sorted') void d.playLine().then(() => { const w = sorter.current?.contentWindow; if (w) tell(w, { type: 'tw:run-done' }); });
      else if (m.type === 'tw:sent') void d.playTubes().then(() => { const w = dispatch.current?.contentWindow; if (w) tell(w, { type: 'tw:run-done' }); });
      else if (m.type === 'tw:print' && m.payload) void d.playPress(m.payload).then(() => { const w = studio.current?.contentWindow; if (w) tell(w, { type: 'tw:run-done' }); });
      else if (m.type === 'tw:guess' && m.payload) void d.playFlaps(m.payload).then(() => { const w = canteen.current?.contentWindow; if (w) tell(w, { type: 'tw:run-done' }); });
      else if (m.type === 'tw:filed') void d.reveal();
      else if (m.type === 'tw:popout') { d.setMode('walk'); pause(); }
      else if (m.type === 'tw:run' && m.payload) void d.playRuns(m.payload, m.kind).then(() => { const w = tv.current?.contentWindow; if (w) tell(w, { type: 'tw:run-done' }); });
    }), stopPoll = poll(6000);
    return () => { stop(); stopMessages(); stopPoll(); };
  }, [ready]);
  // The embedded page gets the keyboard while its screen is in use, and gives it back afterwards.
  useEffect(() => {
    if (mode === 'seat') monitor.current?.focus();
    else if (mode === 'tv') tv.current?.focus();
    else if (mode === 'sorter') sorter.current?.focus();
    else if (mode === 'desk') desk.current?.focus();
    else if (mode === 'board') board.current?.focus();
    else if (mode === 'dispatch') dispatch.current?.focus();
    else if (mode === 'studio') studio.current?.focus();
    else if (mode === 'canteen') canteen.current?.focus();
    else releaseKeyboard();
    if (ready) keypad.show(mode === 'keypad');
  }, [mode, ready]);

  const screens = (patch: Partial<Director['screens']>) => { if (director) Object.assign(director.screens, patch); };
  return (
    <main className={`game ${started ? '' : 'idle'} ${menu === 'end' ? 'ended' : ''}`}>
      <div className="stage" ref={host}>
        <View3D stages={['office', 'stairs']} onError={(e) => set({ error: e.message, ...(game().started && { ready: false, started: false, menu: 'title' }) })} covered={covered} running={(!['settings', 'casefile', 'helper', 'pause', 'credits', 'chapters', 'confirm'].includes(menu) || !started) && !turn}
          onReady={async ({ world, post, camera }) => {
            useLoading.setState({ share: 0.7, label: 'load.rooms', text: 'load.prologueText' });
            const d = await Director.create(world, post);
            qa.mark('director');
            director = d;
            overlay.attach(d);
            const { pictures } = world.stages.get('office')!, note = pictures.get('note')!.canvas.toDataURL();
            setNotes({ note, standup: pictures.get('standup')!.canvas.toDataURL() });
            useLoading.setState({ art: { note, pass: d.passCanvas.toDataURL(), key: bakedUrl('key.avif') } });
            d.frame({ world, post, camera, width: innerWidth, height: innerHeight, dt: 0 });
            await post.compile();
            qa.mark('shaders');
            useLoading.setState({ share: 0.86, label: 'load.street', text: 'load.readyText' });
            if (import.meta.env.DEV || __TEST_BUILD__) Object.assign(window, { director: d, game: { get: game, set } });
            set({ ready: true });
            void d.background(() => useLoading.setState({ share: 1, label: 'load.done', text: 'load.doneText' }));
            if (sessionStorage.getItem('tw-autostart')) { sessionStorage.removeItem('tw-autostart'); asleep = true; play('prologue'); }
          }}
          onFrame={(f) => { touch?.update(); director?.frame(f); overlay.update(); const g = game(), { briefing, solved } = useSession.getState().state!; near.music(pieceFor({ ...g, hurry: g.place === 'suite' && !solved.report && Boolean(briefing) && briefing!.deadline - serverNow() < 60_000 })); }} />
      </div>
      {/* The pages are laid over the projected screens; both stay alive while the player walks around. */}
      <div className={`overlay ${layer} ${mode === 'seat' && !menu ? '' : 'hidden'}`}>
        {opened.current.seat && <iframe className="quad" title={t('ws.title')} width={1440} height={812} src="/prompt-injection/?embed=1" ref={(el) => { monitor.current = el; screens({ monitor: el }); }} />}
        {notes && <img className="quad paper" width={160} height={126} src={notes.standup} alt="standup 9:30" ref={(el) => screens({ standup: el })} />}
        {notes && <button className="quad paper" aria-label={`${t('ws.notePrev')}: ${state.note}`} onClick={() => director!.setMode('note')} ref={(el) => screens({ note: el })}><img src={notes.note} width={160} height={160} alt="" /></button>}
      </div>
      <div className={`overlay ${layer} ${mode === 'tv' && !menu ? '' : 'hidden'}`}>
        {opened.current.tv && <iframe className="quad" title={t('rb.title')} width={1440} height={811} src="/robot/?embed=1" allow="clipboard-write; clipboard-read" ref={(el) => { tv.current = el; screens({ tv: el }); }} />}
      </div>
      <div className={`overlay ${layer} ${mode === 'sorter' && !menu ? '' : 'hidden'}`}>
        {opened.current.sorter && <iframe className="quad" title={t('so.title')} width={1440} height={812} src="/sorting/?embed=1" ref={(el) => { sorter.current = el; screens({ sorter: el }); }} />}
      </div>
      <div className={`overlay ${layer} ${mode === 'desk' && !menu ? '' : 'hidden'}`}>
        {opened.current.desk && <iframe className="quad" title={t('bf.title')} width={1440} height={812} src="/briefing/?embed=1" ref={(el) => { desk.current = el; screens({ desk: el }); }} />}
      </div>
      <div className={`overlay ${layer} ${mode === 'dispatch' && !menu ? '' : 'hidden'}`}>
        {opened.current.dispatch && <iframe className="quad" title={t('dp.title')} width={1440} height={812} src="/dispatch/?embed=1" ref={(el) => { dispatch.current = el; screens({ dispatch: el }); }} />}
      </div>
      <div className={`overlay ${layer} ${mode === 'studio' && !menu ? '' : 'hidden'}`}>
        {opened.current.studio && <iframe className="quad" title={t('st.title')} width={1440} height={812} src="/studio/?embed=1" ref={(el) => { studio.current = el; screens({ studio: el }); }} />}
      </div>
      <div className={`overlay ${layer} ${mode === 'canteen' && !menu ? '' : 'hidden'}`}>
        {opened.current.canteen && <iframe className="quad" title={t('ct.title')} width={1440} height={812} src="/canteen/?embed=1" ref={(el) => { canteen.current = el; screens({ canteen: el }); }} />}
      </div>
      <div className={`overlay ${layer} ${mode === 'board' && !menu ? '' : 'hidden'}`}>
        {opened.current.board && <iframe className="quad" title={t('mark.board')} width={1440} height={812} src="/briefing/?embed=1&view=board" ref={(el) => { board.current = el; screens({ board: el }); }} />}
      </div>
      <div className="fade" style={{ opacity: fade }}>{fade === 1 && <p role="status">{t('hud.moment')}</p>}</div>
      {PAGES.includes(mode) && !menu && !turn && <CallHelper floating onClick={consult} />}
      {menu === 'helper' && <Helper onClose={resume} />}
      {turn && <div className="tw turn" role="dialog" aria-label={t('phone.turn')}><span dangerouslySetInnerHTML={{ __html: icon('turn', '5em') }} /><h2>{t('phone.turn')}</h2><p>{t('phone.turnText')}</p><button className="btn line" onClick={() => setStay(true)}>{t('phone.stay')}</button></div>}
    </main>
  );
}

export function mount(host: HTMLElement, m: Menus, fail: (e: unknown) => void) {
  menus = m;
  void sound.load('water').catch(() => {});
  // The first click or key on the title lets the water be heard.
  const hear = () => { for (const type of ['pointerup', 'keydown']) removeEventListener(type, hear, true); if (!game().started) { sound.start(); sound.ambience('title'); } };
  for (const type of ['pointerup', 'keydown']) addEventListener(type, hear, true);
  useLoading.setState({ share: 0.35, label: 'load.prologue' });
  overlay = new Overlay(document.body);
  keypad = new Keypad(document.body, { submit: (pin) => director!.enterPin(pin), leave: () => { director!.setMode('walk'); lock(); } });
  if (qa.on) document.documentElement.dataset.motion = 'reduced';
  try { createRoot(host).render(<Game />); } catch (e) { fail(e); }
}
