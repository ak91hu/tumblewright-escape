import '@fontsource-variable/caveat/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import './common.css';
import { iconPath, type IconName } from '@tumblewright/hud';
import { useEffect, useState } from 'react';
import type { Task } from '../api';
import { t, time } from '../i18n';
import { helpsOf, ROOM, send, serverNow, solvedTask, useSession } from '../session';

export type { IconName };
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
  const state = useSession((s) => s.state!), { hints } = state, hint = hints[task], room = ROOM.includes(task), now = useNow(), [busy, setBusy] = useState(false);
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
        : <><button type="button" className="ghost" disabled={busy} onClick={() => void next()}>{t(room ? 'help.use' : 'hint.next')}</button><small>{room ? t('help.left', { n: helpsOf(hints).left, total: helpsOf(hints).total }) : t('hint.cost')}</small></>)}
    </div>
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
