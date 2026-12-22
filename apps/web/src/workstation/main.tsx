import '@tumblewright/hud/hud.css';
import './workstation.css';
import { Hud } from '@tumblewright/hud';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CameraRig, POSES, quadTransform, View3D } from '../engine/view';
import { desktopArt } from '../engine/labels';
import { station } from '../game/station';
import { SIGNS, t } from '../i18n';
import { qa } from '../qa';
import { near } from '../near';
import { embedded, open, poll, send, tell, useSession } from '../session';
import { useSettings } from '../settings';
import { Icon, Language, PairForm, Splash } from '../ui/common';
import { useDevice } from '../ui/device';
import { Desktop, urlOf, useRoute } from './desktop';

/** In the game only the screen is drawn; the monitor around it belongs to the 3D scene of the game. */
function Embedded() {
  const [route, go] = useRoute();
  useEffect(() => {
    tell(parent, { type: 'tw:ready' });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') tell(parent, { type: 'tw:leave' });
      else if (e.key.toLowerCase() === 'e' && !(e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable]'))) tell(parent, { type: 'tw:leave', payload: 'e' });
    };
    const note = () => tell(parent, { type: 'tw:note' });
    addEventListener('keydown', key);
    addEventListener('tw:note', note);
    return () => { removeEventListener('keydown', key); removeEventListener('tw:note', note); };
  }, []);
  return <Desktop route={route} go={go} />;
}

function Standalone() {
  const [route, go] = useRoute(), state = useSession((s) => s.state!), { solved, mode } = state;
  const small = useDevice((d) => d.small), [ready, setReady] = useState(false), [error, setError] = useState(''), [zoom, setZoom] = useState(false), [notes, setNotes] = useState<{ note: string; standup: string }>();
  const screen = useRef<HTMLDivElement>(null), note = useRef<HTMLButtonElement>(null), standup = useRef<HTMLImageElement>(null), frame = useRef<HTMLDivElement>(null), hud = useRef<Hud>(undefined);
  const rig = useRef(new CameraRig()), mouse = useRef({ x: 0, y: 0 }), wheel = useRef(1), view = useRef({ zoom, route });
  view.current = { zoom, route };
  useEffect(() => {
    const h = new Hud(frame.current!);
    hud.current = h;
    h.onCode = async (pin) => {
      const r = await send<{ pinOk: boolean; badgeOk: boolean; locked: boolean }>('/door', { pin, check: true }).catch(() => undefined);
      near.ui(r?.pinOk ? 'good' : 'bad');
      return t(!r ? 'ws.codeFailed' : r.locked ? 'say.doorWaitShort' : !r.pinOk ? 'ws.codeBad' : useSession.getState().state!.mode === 'game' ? 'ws.codeOkGame' : r.badgeOk ? 'ws.codeOk' : 'ws.needPass');
    };
    const move = (e: PointerEvent) => { mouse.current = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 }; };
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.key === 'Escape') setZoom(false);
      else if (e.key.toLowerCase() === 'q' && !typing) setZoom((z) => !z);
    };
    const scroll = (e: WheelEvent) => { if (view.current.zoom) wheel.current = Math.min(1.6, Math.max(0.6, wheel.current + e.deltaY * 0.0008)); };
    const show = () => setZoom(true);
    addEventListener('pointermove', move);
    addEventListener('keydown', key);
    addEventListener('wheel', scroll, { passive: true });
    addEventListener('tw:note', show);
    return () => { h.root.remove(); removeEventListener('pointermove', move); removeEventListener('keydown', key); removeEventListener('wheel', scroll); removeEventListener('tw:note', show); };
  }, []);
  useEffect(() => {
    const h = hud.current!;
    h.station(zoom ? undefined : station(urlOf(route), solved));
    h.inspect(zoom ? { kicker: t('inspect.evidence', { n: '01' }), title: t('inspect.note'), text: t('inspect.noteText'), transcript: [t('inspect.transcript'), SIGNS.transcript(state.note)], icon: 'note' } : undefined);
    h.keys(small ? [] : zoom ? [[['Q'], t('menu.back')], [['Scroll'], t('keys.zoom')]] : solved.unlock ? [] : [[['Q'], `${t('act.inspect')} · ${t('act.note')}`]]);
    h.pill(zoom || small ? undefined : !solved.unlock ? t('ws.typePassword') : mode === 'game' && solved.badge && !solved.badgePicked ? t('ws.passWaiting') : solved.pin && solved.badge ? t('ws.done') : route === 'email' ? t('ws.makeAct') : route === 'helpdesk' ? t('ws.askBot') : t('ws.openApps'), !solved.unlock ? 'keyboard' : route === 'email' ? 'mail' : route === 'helpdesk' ? 'chat' : 'bulb');
    h.visible = ready;
  }, [zoom, route, ready, state, small]);
  return (
    <main className="ws">
      <View3D stages={['office']} page="desk" running={!small || zoom || !ready} onError={(e) => setError(e.message)}
        onReady={async ({ world, post, camera }) => {
          world.targetChair!.visible = false;
          const { pictures } = world.current!;
          if (solved.unlock) pictures.get('lockscreen')!.redraw(desktopArt);
          setNotes({ note: pictures.get('note')!.canvas.toDataURL(), standup: pictures.get('standup')!.canvas.toDataURL() });
          rig.current.update(camera, POSES.desk, 1);
          await post.compile();
          setReady(true);
        }}
        onFrame={({ world, post, camera, width, height, dt }) => {
          const { zoom: close, route: r } = view.current, pose = close ? { ...POSES.note, fov: POSES.note.fov * wheel.current } : r === 'home' && !useSession.getState().state!.solved.unlock ? POSES.desk : POSES.screen;
          const still = close || qa.on || useSettings.getState().reduceMotion;
          if (qa.on) rig.current.cut();
          rig.current.update(camera, pose, dt, still ? undefined : mouse.current);
          post.set(world.renderer, world.grade('office'), 1, dt, 0.005);
          const { pictures } = world.current!;
          if (screen.current) screen.current.style.transform = quadTransform(pictures.get('lockscreen')!, camera, width, height, 1440, 812);
          if (note.current) note.current.style.transform = quadTransform(pictures.get('note')!, camera, width, height, 160, 160);
          if (standup.current) standup.current.style.transform = quadTransform(pictures.get('standup')!, camera, width, height, 160, 126);
        }} />
      <div className={`overlay ${zoom || !ready ? 'hidden' : ''}`}>
        <div className="quad" ref={screen}><Desktop route={route} go={go} /><div className="reflection" /></div>
        {notes && <img className="quad paper" ref={standup} src={notes.standup} width={160} height={126} alt={t('sign.standup')} />}
        {notes && <button className="quad paper" ref={note} aria-label={`${t('ws.notePrev')}: ${state.note}`} onClick={() => setZoom(true)}><img src={notes.note} width={160} height={160} alt="" /></button>}
      </div>
      <div ref={frame} className="frame-host" />
      {ready && !zoom && <div className="mode tw">{small && !solved.unlock && <button className="btn line" onClick={() => setZoom(true)}><Icon name="note" />{t('act.note')}</button>}<span className="chip">{t(mode === 'game' ? 'mode.paired' : 'mode.standalone')}</span>{mode === 'standalone' && !solved.unlock && <PairForm />}{!(small && solved.unlock) && <Language />}</div>}
      {zoom && <button className="back tw btn line" onClick={() => setZoom(false)}>{t('ws.backMonitor')}</button>}
      {(!ready || error) && <Splash error={error} />}
    </main>
  );
}

function Page() {
  const { state, error } = useSession();
  useEffect(() => { open('standalone').catch(() => {}); return poll(embedded ? 15000 : 6000); }, []);
  if (!state) return <Splash error={error} />;
  return embedded ? <Embedded /> : <Standalone />;
}
createRoot(document.getElementById('root')!).render(<Page />);
