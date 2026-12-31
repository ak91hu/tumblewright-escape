import './helper.css';
import { iconPath } from '@tumblewright/hud';
import { useEffect, useRef, useState } from 'react';
import { stream } from '../api';
import { t, type Key } from '../i18n';
import { near } from '../near';
import { setState, useSession } from '../session';
import { useDevice } from './device';

const QUICK: Key[] = ['pip.now', 'pip.more', 'pip.answer'];
const Sign = ({ name }: { name: 'chat' | 'back' }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden dangerouslySetInnerHTML={{ __html: iconPath(name) }} />;

/** The button that calls the guide. */
export const CallHelper = ({ onClick, floating }: { onClick(): void; floating?: boolean }) => <button type="button" className={`pip-call${floating ? ' floating' : ''}`} onClick={onClick}><Sign name="chat" /><span>{t('pip.title')}</span></button>;

function Answer({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => void navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }, () => {});
  return <div className="pip-line"><p>{text}</p><button type="button" onClick={copy}>{t(copied ? 'pip.copied' : 'pip.copy')}</button></div>;
}

/** The guide who knows the way through every room, from a first push to the whole answer. */
export function Helper({ onClose }: { onClose(): void }) {
  const talk = useSession((s) => s.state!.helper), [text, setText] = useState(''), [now, setNow] = useState<{ question: string; answer: string }>(), [error, setError] = useState('');
  const log = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null);
  useEffect(() => { log.current!.scrollTop = log.current!.scrollHeight; }, [talk, now]);
  useEffect(() => { if (!useDevice.getState().touch) field.current!.focus(); }, []);
  const send = async (question: string) => {
    if (now || !question.trim()) return;
    setText('');
    setError('');
    setNow({ question, answer: '' });
    near.ui('send');
    try {
      setState(await stream('/helper', { text: question }, (event, data: { text: string }) => { if (event === 'delta') setNow((n) => n && { ...n, answer: n.answer + data.text }); }));
      near.ui('receive');
    } catch (e) {
      near.ui('bad');
      setText(question);
      setError((e as Error).message);
    }
    setNow(undefined);
  };
  return (
    <section className="pip" role="dialog" aria-label={t('pip.title')} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <header><Sign name="chat" /><div><h2>{t('pip.title')}</h2><p>{t('pip.free')}</p></div><button type="button" onClick={onClose} aria-label={t('pip.close')} title={t('pip.close')}>×</button></header>
      <div className="pip-log" ref={log} role="log" aria-live="polite" tabIndex={0}>
        <div className="pip-line"><p>{t('pip.hello')}</p></div>
        {talk.map((m, i) => (m.role === 'user' ? <p className="pip-me" key={i}>{m.text}</p> : <Answer text={m.text} key={i} />))}
        {now && <><p className="pip-me">{now.question}</p><div className="pip-line"><p>{now.answer || t('pip.thinks')}</p></div></>}
        {error && <p className="pip-error" role="alert">{error}</p>}
      </div>
      <div className="pip-quick">{QUICK.map((k) => <button type="button" key={k} disabled={Boolean(now)} onClick={() => void send(t(k))}>{t(k)}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <input ref={field} value={text} onChange={(e) => setText(e.target.value)} maxLength={600} placeholder={t('pip.ask')} aria-label={t('pip.ask')} />
        <button disabled={Boolean(now) || !text.trim()}>{t('pip.send')}</button>
      </form>
    </section>
  );
}
