import '@fontsource-variable/caveat/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import './common.css';
import { iconPath, type IconName } from '@tumblewright/hud';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { stream, type State, type Task } from '../api';
import { LANG, setLanguage, t, time } from '../i18n';
import { answer, near } from '../near';
import { CallHelper, Helper } from './helper';
import { embedded, helpsOf, ROOM, send, serverNow, solvedTask, useSession } from '../session';
import { useSettings } from '../settings';

export type { IconName };

answer();
if (!embedded) {
  near.music('work');
  // In the game the room itself answers when something is solved.
  useSession.subscribe(({ state: now }, { state: before }) => { if (now && before && (Object.keys(now.solved) as (keyof State['solved'])[]).some((k) => now.solved[k] && !before.solved[k])) near.ui('good'); });
}
/** A request to an assistant or a machine: it is heard going out, and so is its answer. */
export async function ask(...request: Parameters<typeof stream>): Promise<State> {
  near.ui('send');
  try { const state = await stream(...request); near.ui('receive'); return state; } catch (e) { near.ui('bad'); throw e; }
}

export const Icon = ({ name, size = 18 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden dangerouslySetInnerHTML={{ __html: iconPath(name) }} />
);

/** Re-renders every second; returns the server clock. */
export function useNow() {
  const [now, setNow] = useState(serverNow);
  useEffect(() => { const id = setInterval(() => setNow(serverNow()), 1000); return () => clearInterval(id); }, []);
  return now;
}

export function Hints({ task }: { task: Task }) {
  const state = useSession((s) => s.state!), { hints } = state, hint = hints[task], room = task !== 'robot', now = useNow(), [busy, setBusy] = useState(false);
  const wait = hint.nextAt ? (hint.nextAt - now) / 1000 : 0;
  const next = async () => {
    if (busy) return;
    setBusy(true);
    try { await send('/hint', { task }); } catch { /* Keep the button available for a retry. */ } finally { setBusy(false); }
  };
  return (
    <div className="hints">
      {hint.texts.map((text, i) => <div className="hint" key={i}><b>{t(room ? 'help.title' : 'hint.title', { n: i + 1, total: hint.total })}</b>{text}</div>)}
      {hint.nextAt !== undefined && !solvedTask(state, task) && (wait > 0
        ? <small>{t('hint.in', { t: time(wait) })}</small>
        : <><button type="button" className="ghost" disabled={busy} onClick={() => void next()}>{t(room ? 'help.use' : 'hint.next')}</button><small>{ROOM.includes(task) ? t('help.left', { n: helpsOf(hints).left, total: helpsOf(hints).total }) : t('hint.cost')}</small></>)}
    </div>
  );
}

/** Calls the guide, turns the sound off and on, changes to the other language and leads to the game. In the game the menu does it. */
export function Language() {
  const { volume, set } = useSettings(), [help, setHelp] = useState(false);
  if (embedded) return null;
  return (
    <>
      <CallHelper onClick={() => setHelp(!help)} />
      {help && createPortal(<Helper onClose={() => setHelp(false)} />, document.body)}
      <button type="button" className="ghost mute" aria-pressed={!volume} aria-label={t('app.mute')} title={t('app.mute')} onClick={() => set({ volume: volume ? 0 : 0.7 })}><Icon name={volume ? 'sound' : 'mute'} /></button>
      <button type="button" className="ghost language" lang={LANG === 'en' ? 'hu' : 'en'} onClick={() => setLanguage(LANG === 'en' ? 'hu' : 'en')}>{t('app.other')}</button>
      <a className="ghost home" href="/" aria-label={t('app.whole')} title={t('app.whole')}><Icon name="home" /></a>
    </>
  );
}

export function PairForm() {
  const [code, setCode] = useState(''), [error, setError] = useState('');
  return (
    <form className="pair" onSubmit={(e) => { e.preventDefault(); send('/pair/claim', { code }).then(() => location.reload(), (x) => setError(x.message)); }}>
      <input value={code} onChange={(e) => setCode(e.target.value)} placeholder={t('pair.enter')} aria-label={t('pair.enter')} maxLength={7} />
      <button className="ghost" disabled={code.length < 6}>{t('pair.join')}</button>
      {error && <span className="bad" role="alert">{error}</span>}
    </form>
  );
}

/** The rooms open in their order; a page that is opened too early says where to go first. */
export function LockedRoom({ room }: { room: 2 | 3 | 4 | 5 | 6 | 7 }) {
  const game = useSession((s) => s.state!.mode === 'game'), link = game ? '/' : { 2: '/prompt-injection/', 3: '/robot/', 4: '/sorting/', 5: '/briefing/', 6: '/dispatch/', 7: '/studio/' }[room];
  return <main className="locked-room"><Icon name="lock" size={44} /><h1>{t('gate.title', { n: room })}</h1><p>{t('gate.text', { n: room - 1 })}</p><a className="primary" href={link} target="_top">{t(game ? 'gate.game' : 'gate.page', { n: room - 1 })}</a></main>;
}

export function Splash({ error }: { error?: string }) {
  return (
    <div className="splash">
      <div className="splash-logo">
        <Icon name="key" size={36} />
        {t('app.title')}
      </div>
      {error
        ? <><p role="alert">{t('app.error')}: {error}</p><button className="primary" onClick={() => location.reload()}>{t('app.retry')}</button></>
        : <><div className="bar"><i /></div><p>{t('app.loading')}</p></>}
    </div>
  );
}
