import './robot.css';
import { blockedSet, DELTA, HEADINGS, inside, key as cellKey, type Course } from '@tumblewright/robot-sim/course';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PREVIEW } from '@tumblewright/robot-sim/course';
import { COURSE } from '@tumblewright/scene';
import { CameraRig, POSES, View3D, type Pose } from '../engine/view';
import { CourseView, Robot } from '../engine/robot';
import type { World } from '../engine/world';
import { parts, t } from '../i18n';
import { qa } from '../qa';
import { near } from '../near';
import { embedded, listen, open, poll, tell, useSession } from '../session';
import { useSettings } from '../settings';
import { Icon, Language, LockedRoom, PairForm, Splash } from '../ui/common';
import { goOn, Panel, type Run } from './panel';

const CAMERAS = ['overview', 'behind', 'ceiling'] as const;

/** On the wall display of the game the 3D scene of the game plays the runs. */
function Embedded() {
  const [running, setRunning] = useState(false), done = useRef<() => void>(undefined);
  useEffect(() => {
    tell(parent, { type: 'tw:ready' });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') tell(parent, { type: 'tw:leave' }); };
    addEventListener('keydown', key);
    const stop = listen((m) => { if (m.type === 'tw:run-done') { setRunning(false); done.current?.(); } });
    return () => { removeEventListener('keydown', key); stop(); };
  }, []);
  return (
    <div className="tv">
      <header><b>{t('rb.control')}</b><span className="online"><i className="dot" />{t('rb.connected')}</span>
        <button className="ghost" onClick={() => { window.open('/robot/', '_blank', 'noopener'); tell(parent, { type: 'tw:popout' }); }}><Icon name="open" />{t('os.openBrowser')}</button>
      </header>
      <Panel running={running} play={(runs, kind) => new Promise<void>((resolve) => {
        done.current = resolve;
        setRunning(true);
        tell(parent, { type: 'tw:run', kind, payload: JSON.stringify(runs) });
      })} pairing />
    </div>
  );
}

function Standalone() {
  const { mode, bonus } = useSession((s) => s.state!);
  const [ready, setReady] = useState(false), [error, setError] = useState(''), [camera, setCamera] = useState<(typeof CAMERAS)[number]>('overview'), [speed, setSpeed] = useState(1), [paused, setPaused] = useState(false);
  const [status, setStatus] = useState({ face: 'wait', label: t('rb.waiting'), course: t('rb.preview') }), [running, setRunning] = useState(false), [certificate, setCertificate] = useState(false);
  const view = useRef<CourseView>(undefined), world = useRef<World>(undefined), rig = useRef(new CameraRig()), live = useRef({ camera, speed, paused }), turn = useRef(0), playback = useRef(0);
  live.current = { camera, speed, paused };
  const [telemetry, setTelemetry] = useState({ steps: 0, heading: 'N' as (typeof HEADINGS)[number], front: false, left: true, right: false }), played = useRef<{ course: Course; moves: number }>({ course: PREVIEW, moves: 0 });
  /** Reads position and heading from the model, so the display shows what the robot really does. */
  const read = (v: CourseView) => {
    const { root } = v.robot, x = Math.round((root.position.x - COURSE.x) / COURSE.cell - 0.5), y = Math.round((-root.position.z - COURSE.y) / COURSE.cell - 0.5), d = ((Math.round(-root.rotation.y / (Math.PI / 2)) % 4) + 4) % 4, blocked = blockedSet(played.current.course);
    const wall = (turn: number) => { const [dx, dy] = DELTA[HEADINGS[(d + turn) % 4]]; return !inside(x + dx, y + dy) || blocked.has(cellKey(x + dx, y + dy)); };
    const next = { steps: v.moves, heading: HEADINGS[d], front: wall(0), left: wall(3), right: wall(1) };
    setTelemetry((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, button, .editor')) return;
      if ('123'.includes(e.key)) setCamera(CAMERAS[Number(e.key) - 1]);
      if (e.key === ' ') { e.preventDefault(); setPaused((p) => !p); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const play = async (runs: Run[], kind: 'test' | 'submission') => {
    const v = view.current!, id = ++playback.current;
    setRunning(true);
    setPaused(false);
    for (const { course, result, label } of runs) {
      played.current = { course, moves: 0 };
      setStatus({ face: 'run', label: t('rb.running'), course: course.id === 'preview' ? t('rb.preview') : label });
      const completed = await v.play(course, result, label);
      if (id !== playback.current) return;
      if (!completed) break;
      const goal = result.outcome === 'goal';
      near.ui(goal ? 'good' : 'bad');
      setStatus((s) => ({ ...s, face: goal ? 'happy' : 'error', label: goal ? t('rb.goal') : t('rb.error') }));
      await new Promise((r) => setTimeout(r, goal ? 700 : 1600));
      if (id !== playback.current) return;
    }
    setRunning(false);
    if (kind === 'submission') {
      if (runs.every((r) => r.result.outcome === 'goal')) { setCertificate(true); v.robot.wave(4); }
      played.current = { course: PREVIEW, moves: 0 };
      v.setCourse(PREVIEW);
      v.home();
      v.robot.show('wait', t('face.wait'));
      setStatus({ face: 'wait', label: t('rb.waiting'), course: t('rb.preview') });
    }
  };
  const behind = (robot: Robot): Pose => {
    const p = robot.root.position, yaw = (turn.current += Math.atan2(Math.sin(robot.root.rotation.y - turn.current), Math.cos(robot.root.rotation.y - turn.current)) * 0.06);
    // Robot coordinates back to Blender axes.
    const x = p.x, y = -p.z, dx = -Math.sin(yaw), dy = Math.cos(yaw);
    return { at: [Math.max(-0.6, x - dx * 1.15), Math.max(9.15, y - dy * 1.15), 1.35], look: [x + dx * 0.9, y + dy * 0.9, 0.25], fov: 62 };
  };

  return (
    <main className="rb">
      <header><h1><Icon name="key" size={24} />{t('rb.title')}</h1><span className="path">/robot/</span>
        <span className="right">{mode === 'game' ? <span><i className="dot" />{t('mode.paired')}</span> : <PairForm />}<Language /><span className="pill"><Icon name="robot" size={16} />{t(mode === 'game' ? 'mode.game' : 'mode.standalone')}</span></span>
      </header>
      <div className="view">
        <View3D stages={['office']} page="robot" onError={(e) => setError(e.message)}
          onReady={async ({ world: w, post, camera: cam }) => {
            world.current = w;
            const robot = new Robot(), course = new CourseView(robot);
            w.current!.root.add(robot.root, course.root);
            robot.root.traverse((o) => { o.frustumCulled = false; });
            course.setCourse(PREVIEW, true);
            course.home();
            view.current = course;
            w.updateShadows();
            rig.current.update(cam, POSES.overview, 1);
            await post.compile();
            setReady(true);
          }}
          onFrame={({ world: w, post, camera: cam, dt }) => {
            const v = view.current!, l = live.current;
            v.speed = l.speed;
            v.paused = l.paused;
            v.update(dt);
            v.robot.update(dt, w.time);
            if (v.changed) { w.updateShadows(); v.changed = false; read(v); }
            post.set(w.renderer, w.grade('office'), 1, dt, 0.005);
            const pose: Pose = l.camera === 'behind' ? behind(v.robot) : POSES[l.camera];
            if (qa.on || useSettings.getState().reduceMotion) rig.current.cut();
            rig.current.update(cam, pose, dt, undefined, 4);
          }} />
        <div className="glass seg cams">{CAMERAS.map((c, i) => <button key={c} aria-pressed={camera === c} title={String(i + 1)} onClick={() => setCamera(c)}>{t(`rb.${c}`)}</button>)}</div>
        <div className="glass seg speed">{[1, 2, 4].map((n) => <button key={n} aria-pressed={speed === n} onClick={() => setSpeed(n)}>{n}×</button>)}</div>
        <div className="glass readout" role="status">
          <div className={`state ${status.face}`}><Icon name="robot" size={22} /><div><span>{t('rb.robot')}</span><b>{paused ? t('rb.paused') : status.label}</b></div></div>
          <div><span>{t('rb.stepsLabel')}</span><b className="num">{telemetry.steps} / 300</b></div>
          <div className="sensors"><span>{t('rb.sensors')}</span><b className="num">{([telemetry.front, telemetry.left, telemetry.right].map((on, i) => [parts('rb.sides')[i], on] as const)).map(([k, on], i) => <span key={k}>{i ? ' · ' : ''}<i className={on ? 'on' : ''}>{k}</i></span>)}</b></div>
          <div><span>{t('rb.heading')}</span><b className="num">{t(`rb.${telemetry.heading}`)}</b></div>
          {running && <div className="tools"><button className="ghost" onClick={() => setPaused((p) => !p)}>{t(paused ? 'menu.resume' : 'rb.pause')}</button><button className="ghost" onClick={() => { playback.current++; view.current!.stop(); setRunning(false); setPaused(false); view.current!.robot.show('wait', t('face.wait')); setStatus((s) => ({ ...s, face: 'wait', label: t('rb.waiting') })); }}>{t('rb.stop')}</button></div>}
          <div className="course"><span>{t('rb.courseLabel')}</span><b>{status.course}</b></div>
        </div>
        {certificate && mode === 'standalone' && (
          <div className="certificate" role="dialog" aria-label={t('rb.cert')}>
            <small>{t('rb.cert')} · {t('app.title')}</small><h2>{t('rb.certTitle')}</h2><p>{t('rb.certText')}</p>
            {bonus && <p className="star"><Icon name="star" />{t('rb.certBonus')}</p>}<p>{t('rb.certNote')}</p>
            <div><button className="primary" onClick={() => goOn().catch((e: Error) => setError(e.message))}>{t('rb.continue')}</button><button className="ghost" onClick={() => setCertificate(false)}>{t('app.close')}</button></div>
          </div>
        )}
        {(!ready || error) && <div className="veil"><Splash error={error} /></div>}
      </div>
      <Panel play={play} running={running || !ready} />
    </main>
  );
}

function Page() {
  const { state, error } = useSession();
  useEffect(() => { open('standalone').catch(() => {}); return poll(embedded ? 15000 : 6000); }, []);
  if (!state) return <Splash error={error} />;
  if (!state.solved.door) return <LockedRoom room={2} />;
  return embedded ? <Embedded /> : <Standalone />;
}
createRoot(document.getElementById('root')!).render(<Page />);
