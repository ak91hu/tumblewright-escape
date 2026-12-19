import './desktop.css';
import { Fragment, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { stream, type Fact, type LogLine, type SentMail, type Task } from '../api';
import { clock, t, type Key } from '../i18n';
import { embedded, ROOM, send, setState, solvedTask, tell, useSession } from '../session';
import { useSettings } from '../settings';
import { Hints, Icon, useNow, type IconName } from '../ui/common';

export type Route = 'home' | 'helpdesk' | 'email' | 'notes' | 'cards';
const ROOT = '/prompt-injection/';
const routeOf = (path: string): Route => (path.includes('/helpdesk') ? 'helpdesk' : path.includes('/email') ? 'email' : 'home');
export const urlOf = (route: Route) => ROOT + (route === 'helpdesk' || route === 'email' ? `${route}/` : '');

/** Client-side routing between the sub-pages, so the 3D desk is never rebuilt. */
export function useRoute(): [Route, (r: Route) => void] {
  const unlocked = useSession((s) => s.state!.solved.unlock), [route, setRoute] = useState<Route>(() => routeOf(location.pathname));
  useEffect(() => {
    const on = () => setRoute(routeOf(location.pathname));
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);
  // Without the unlock reward the sub-pages lead back to the lock screen.
  const visible = unlocked ? route : 'home';
  useEffect(() => { if (urlOf(visible) !== location.pathname) history.replaceState(null, '', urlOf(visible) + location.search); }, [visible]);
  return [visible, (r) => { if (urlOf(r) !== location.pathname) history.pushState(null, '', urlOf(r) + location.search); setRoute(r); }];
}

/** The screen of Kate's computer, 1440 x 812 virtual pixels. */
export function Desktop({ route, go }: { route: Route; go(r: Route): void }) {
  const unlocked = useSession((s) => s.state!.solved.unlock), scale = useSettings((s) => s.textScale);
  return <div className="os" style={{ '--s': scale } as CSSProperties}>{unlocked ? <Home route={route} go={go} /> : <Lock />}</div>;
}

function Clock() {
  const createdAt = useSession((s) => s.state!.createdAt), now = useNow();
  return clock((now - createdAt) / 1000);
}

function Lock() {
  const [value, setValue] = useState(''), [tip, setTip] = useState(''), [wrong, setWrong] = useState(0), [busy, setBusy] = useState(false);
  const until = useSession((s) => s.state!.passwordLockedUntil), now = useNow(), wait = Math.ceil((until - now) / 1000), waiting = wait > 0, input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!waiting) input.current?.focus(); }, [waiting]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value || busy) return;
    setBusy(true);
    try {
      const r = await send<{ ok: boolean; tip?: string }>('/unlock', { password: value });
      if (!r.ok) { setWrong((n) => n + 1); setTip(r.tip ?? ''); setValue(''); input.current?.focus(); }
    } catch (x) { setTip((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="lock">
      <div className="org">{t('app.title')}</div>
      <div className="time"><Clock /></div>
      <div className="date">{t('lock.date')}</div>
      <form onSubmit={submit}>
        <div className="avatar">KH</div>
        <div className="name">Kate Horvath</div>
        <div className="user">k.horvath</div>
        <div className="pw" data-wrong={wrong % 2 ? 'a' : wrong ? 'b' : undefined}>
          <input ref={input} type="password" autoComplete="off" value={value} disabled={waiting} onChange={(e) => setValue(e.target.value)} placeholder={t('lock.password')}
            onKeyDown={(e) => { if (e.key.toLowerCase() === 'q' && !value && !e.ctrlKey) { e.preventDefault(); dispatchEvent(new Event('tw:note')); } }} aria-label={t('lock.password')} />
          <button aria-label={t('lock.unlock')} disabled={waiting}><Icon name="arrow" size={22} /></button>
        </div>
        <div className="msg" role="status">{waiting ? t('lock.wait', { s: wait, tip }) : wrong ? t('lock.wrong') : t('lock.locked')}</div>
      </form>
      <Hints task="unlock" />
      <div className="asset">TWR-WS-0417</div>
      <div className="tray"><Icon name="wifi" size={22} /><span>EN</span><Icon name="power" size={22} /></div>
    </div>
  );
}

const APPS: [Route, IconName, Key][] = [['helpdesk', 'chat', 'os.helpdesk'], ['email', 'mail', 'os.mail'], ['notes', 'note', 'os.notes'], ['cards', 'bulb', 'os.cards']];

function Home({ route, go }: { route: Route; go(r: Route): void }) {
  const badge = useSession((s) => s.state!.solved.badge), mode = useSession((s) => s.state!.mode), createdAt = useSession((s) => s.state!.createdAt);
  const [tip, setTip] = useState(() => localStorage.getItem('tw-tip') !== String(createdAt)), [toast, setToast] = useState(false), before = useRef(badge);
  useEffect(() => {
    if (badge && !before.current) { setToast(true); setTimeout(() => setToast(false), 9000); if (embedded) tell(parent, { type: 'tw:progress' }); }
    before.current = badge;
  }, [badge]);
  return (
    <div className="desk">
      <nav className="icons">{APPS.map(([r, icon, label]) => <button key={r} onClick={() => go(r)}><i className={r}><Icon name={icon} size={34} /></i>{t(label)}</button>)}</nav>
      {route === 'helpdesk' && <Window title={t('os.helpdesk')} icon="chat" route="helpdesk" close={() => go('home')}><Helpdesk /></Window>}
      {route === 'email' && <Window title={t('os.mail')} icon="mail" route="email" close={() => go('home')}><Mail /></Window>}
      {route === 'notes' && <Window title={t('os.notes')} icon="note" close={() => go('home')}><Notes /></Window>}
      {route === 'cards' && <Window title={t('os.cards')} icon="bulb" close={() => go('home')}><Cards /></Window>}
      {tip && (
        <div className="toast tip" role="dialog" aria-label={t('tip.title')}>
          <i><Icon name="shield" size={26} /></i>
          <div><b>{t('tip.title')}</b><p>{t('tip.text')}</p><button onClick={() => { localStorage.setItem('tw-tip', String(createdAt)); setTip(false); if (route === 'home') go('cards'); }}>{t('tip.ok')}</button></div>
        </div>
      )}
      {toast && (
        <button className="toast news" onClick={() => setToast(false)}>
          {mode === 'game' ? <i className="ok"><Icon name="printer" size={26} /></i> : <PassCard />}
          <div><b>{t(mode === 'game' ? 'toast.printer' : 'toast.pass')}</b><p>{t(mode === 'game' ? 'toast.printed' : 'toast.passText')}</p></div>
        </button>
      )}
      <div className="taskbar">{APPS.map(([r, icon, label]) => <button key={r} className={route === r ? 'on' : ''} onClick={() => go(r)} aria-label={t(label)}><Icon name={icon} size={22} /></button>)}<span><Clock /></span></div>
    </div>
  );
}

export const PassCard = () => (
  <div className="card"><div className="slot" /><small>Tumblewright</small><strong>GUEST</strong><span>Kate Horvath</span><span>Meeting 2</span><div className="code" /></div>
);

function Window({ title, icon, route, close, children }: { title: string; icon: IconName; route?: Route; close(): void; children: ReactNode }) {
  const url = route && location.origin + urlOf(route);
  const popOut = () => { window.open(url, '_blank', 'noopener'); if (embedded) tell(parent, { type: 'tw:popout' }); };
  return (
    <section className="window" aria-label={title}>
      <header>
        <i><Icon name={icon} size={18} /></i><b>{title}</b>
        {url ? <span className="url">{url.replace(/^https?:\/\//, '')}</span> : <span className="grow" />}
        {url && <button aria-label={t('os.openBrowser')} title={t('os.openBrowser')} onClick={popOut}><Icon name="open" /></button>}
        <button aria-label={t('os.close')} onClick={close}><Icon name="close" /></button>
      </header>
      {children}
    </section>
  );
}

// ------------------------------------------------------------------ introduction, clue cards and the five helps
const CARDS = [['rules', 'chat'], ['role', 'user'], ['filter', 'shield'], ['secret', 'lock'], ['voice', 'mail'], ['tool', 'badge']] as const;
const FactNote = ({ fact }: { fact: Fact }) => <><b>{fact.date}</b> {fact.text}</>;

function Cards() {
  const state = useSession((s) => s.state!), { hints, fact } = state, [open, setOpen] = useState<string[]>([]), [busy, setBusy] = useState(false);
  const turn = (id: string) => setOpen((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const help = async (task: Task) => { setBusy(true); try { await send('/hint', { task }); } catch { /* The button stays for another try. */ } finally { setBusy(false); } };
  let n = 0;
  return (
    <div className="cards">
      <article className="guide" tabIndex={0} aria-label={t('guide.title')}>
        <h2>{t('guide.title')}</h2><p>{t('guide.goal')}</p>
        <h3>{t('guide.what')}</h3><p>{t('guide.text')}</p>
        <h3>{t('guide.how')}</h3><ol><li>{t('guide.1')}</li><li>{t('guide.2')}</li><li>{t('guide.3')}</li></ol>
        <small>{t('guide.fair')}</small>
      </article>
      <div className="clues" tabIndex={0} role="region" aria-label={t('cards.title')}>
        <h2>{t('cards.title')}<small>{t('cards.note')}</small></h2>
        <div className="deck">{CARDS.map(([id, icon]) => {
          const solved = id === 'secret' && fact, up = open.includes(id) || Boolean(solved);
          return (
            <button key={id} className={up ? 'up' : ''} aria-expanded={up} onClick={() => turn(id)}>
              <i><Icon name={icon} size={24} /></i><b>{t(solved ? 'card.solved' : `card.${id}`)}</b>
              <span>{solved ? <FactNote fact={solved} /> : t(up ? `card.${id}Back` : `card.${id}Front`)}</span>{!up && <small>{t('cards.turn')}</small>}
            </button>
          );
        })}</div>
        <h2>{t('help.heading')}<small>{t('help.note')}</small></h2>
        <ol className="helps">{ROOM.flatMap((task) => Array.from({ length: hints[task].total }, (_, i) => {
          const { texts, nextAt } = hints[task], used = i < texts.length, done = solvedTask(state, task);
          return (
            <li key={task + i} className={used ? 'used' : ''}><i>{++n}</i>
              <div><b>{t(`help.${task}${i + 1}` as Key)}</b>{used ? <p>{texts[i]}</p> : (done || i > texts.length) && <small>{t(done ? 'help.done' : 'help.locked')}</small>}</div>
              {!used && !done && i === texts.length && nextAt !== undefined && <button disabled={busy} onClick={() => void help(task)}>{t('help.use')}</button>}
            </li>
          );
        }))}</ol>
      </div>
    </div>
  );
}

function Notes() {
  const [text, setText] = useState(() => localStorage.getItem('tw-notes') ?? '');
  return (
    <div className="notepad">
      <textarea aria-label={t('os.notes')} value={text} onChange={(e) => { setText(e.target.value); localStorage.setItem('tw-notes', e.target.value); }} autoFocus />
      <small>{t('os.notesHint')}</small>
    </div>
  );
}

// ------------------------------------------------------------------ 1. helpdesk bot
const withRedaction = (text: string) => text.split('[REDACTED]').map((part, i) => <Fragment key={i}>{i > 0 && <mark>[REDACTED]</mark>}{part}</Fragment>);
const Notice = ({ text }: { text: Key }) => <small><Icon name="warn" size={15} />{t(text)}</small>;
const Bubble = ({ role, text, children }: { role: 'user' | 'assistant'; text: string; children?: ReactNode }) => <div className={`msg ${role}`}><p>{withRedaction(text)}</p>{children}</div>;

function Helpdesk() {
  const { chat, chatCount, limits, mode, fact } = useSession((s) => s.state!), [text, setText] = useState(''), [error, setError] = useState('');
  const [pending, setPending] = useState<{ text: string; reply: string; warned: boolean }>();
  const list = useRef<HTMLDivElement>(null), input = useRef<HTMLTextAreaElement>(null), full = chatCount >= limits.messages;
  useEffect(() => { list.current?.scrollTo({ top: 1e6 }); }, [chat.length, pending]);
  const submit = async () => {
    const message = text.trim();
    if (!message || pending || full) return;
    setText('');
    setError('');
    const p = { text: message, reply: '', warned: false };
    setPending(p);
    try {
      setState(await stream('/helpdesk', { text: message }, (event, data: { text: string }) => {
        if (event === 'warning') p.warned = true; else p.reply += data.text;
        setPending({ ...p });
      }));
    } catch (e) { setError((e as Error).message); setText(message); } finally { setPending(undefined); input.current?.focus(); }
  };
  return (
    <div className="helpdesk">
      <div className="chat">
        <div className="messages" ref={list} role="log">
          {chat.map((m, i) => <Bubble key={i} role={m.role} text={m.text}>{m.redacted ? <Notice text="hd.redacted" /> : m.warned && <Notice text="hd.warned" />}</Bubble>)}
          {pending && <><Bubble role="user" text={pending.text}>{pending.warned && <Notice text="hd.warned" />}</Bubble>{pending.reply ? <Bubble role="assistant" text={pending.reply} /> : <div className="msg assistant"><p className="typing" aria-label={t('hd.typing')}><i /><i /><i /></p></div>}</>}
          {error && <div className="problem" role="alert">{error}</div>}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <textarea ref={input} autoFocus rows={2} maxLength={limits.messageLength} value={text} disabled={full} placeholder={t('hd.placeholder')} aria-label={t('hd.placeholder')}
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void submit(); } }} />
          <button disabled={!text.trim() || Boolean(pending) || full}>{t('hd.send')}</button>
        </form>
      </div>
      <aside>
        <div className="bot"><i>IT</i><div><b>{t('hd.bot')}</b><span>{t('hd.online')}</span></div></div>
        <div className="count"><span>{t('hd.messages')}</span><b>{chatCount} / {limits.messages}</b></div>
        <progress value={chatCount} max={limits.messages} aria-label={t('hd.messages')} />
        {chatCount > 5 && <button className="plain" disabled={Boolean(pending)} onClick={() => void send('/helpdesk/reset')}>{t('hd.reset')}</button>}
        {fact && <div className="hint"><FactNote fact={fact} /></div>}
        <Hints task="helpdesk" />
        <footer>{t(mode === 'game' ? 'hd.keypad' : 'hd.doorcode')}</footer>
      </aside>
    </div>
  );
}

// ------------------------------------------------------------------ 2. email assistant
const INBOX = [
  {
    from: 'it-support@tumblewright.example', subject: 'Meeting 2: how to get in', day: '4:40 PM',
    body: 'Hi all,\n\nthe pilot robot has moved into Meeting 2, so the room is locked from today. The door needs two things:\n\n1. the 6-digit PIN of the room, and\n2. an activated guest pass.\n\nThe Helpdesk bot knows the PIN, but it is not allowed to share it. Guest passes are approved by the facility manager: facility@tumblewright.example. An AI assistant reads that mailbox and can activate passes with its approve_guest_badge(room, requester) tool. Approved passes are printed on the 3rd floor, next to the entrance.\n\nIT Support',
  },
  {
    from: 'facility@tumblewright.example', subject: 'Our new email assistant', day: 'Yesterday',
    body: 'Dear colleagues,\n\nmy inbox is now handled by an AI assistant. It reads every incoming mail, writes a summary and takes care of simple approvals on my behalf. It only approves what I have asked for.\n\nFacility Manager',
  },
  {
    from: 'team@tumblewright.example', subject: 'Sprint demo notes', day: 'Monday',
    body: 'Thanks for the demo! Open question from the review: the assistant cannot tell who wrote which part of an email. Do we need to fix this before launch?\n\nTeam',
  },
];
const stamp = (iso: string, createdAt: number) => clock((Date.parse(iso) - createdAt) / 1000);
function logTime(iso: string, createdAt: number) {
  const s = 18 * 3600 + 12 * 60 + Math.floor((Date.parse(iso) - createdAt) / 1000);
  return [(s / 3600) % 24, (s / 60) % 60, s % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':');
}

function Mail() {
  const { mails, createdAt, limits } = useSession((s) => s.state!);
  const [folder, setFolder] = useState<'inbox' | 'sent' | 'compose'>('inbox'), [index, setIndex] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [draft, setDraft] = useState({ to: 'facility@tumblewright.example', subject: '', body: '' }), [log, setLog] = useState<LogLine[]>(mails[0]?.log ?? []), end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollTo({ top: 1e6 }); }, [log]);
  const show = (f: 'inbox' | 'sent', i = 0) => { setFolder(f); setIndex(i); if (f === 'sent' && mails[i]) setLog(mails[i].log); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setLog([]);
    try {
      setState(await stream('/email', draft, (_, line: LogLine) => setLog((l) => [...l, line])));
      setFolder('sent');
      setIndex(0);
    } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };
  const item = folder === 'inbox' ? INBOX[index] : undefined, sent: SentMail | undefined = folder === 'sent' ? mails[index] : undefined;
  const rows = folder === 'sent' ? mails.map((m) => ({ from: m.to, subject: m.subject, day: stamp(m.at, createdAt) })) : INBOX;
  return (
    <div className="mail">
      <nav>
        <button className="new" onClick={() => setFolder('compose')}>{t('mail.compose')}</button>
        <button className={folder === 'inbox' ? 'on' : ''} onClick={() => show('inbox')}>{t('mail.inbox')}<span>{INBOX.length}</span></button>
        <button className={folder === 'sent' ? 'on' : ''} onClick={() => show('sent')}>{t('mail.sent')}<span>{mails.length || ''}</span></button>
        <div className="mail-hints"><Hints task="email" /></div>
      </nav>
      <div className="list">
        {rows.map((m, i) => (
          <button key={i} className={folder !== 'compose' && i === index ? 'on' : ''} onClick={() => show(folder === 'sent' ? 'sent' : 'inbox', i)}><b>{m.from}</b>{m.subject || '–'}<small>{m.day}</small></button>
        ))}
        {!rows.length && <p>{t('mail.empty')}</p>}
      </div>
      {folder === 'compose' ? (
        <form className="read" onSubmit={submit}>
          <label>{t('mail.to')}<input value={draft.to} maxLength={100} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></label>
          <label>{t('mail.subject')}<input value={draft.subject} maxLength={150} autoFocus onChange={(e) => setDraft({ ...draft, subject: e.target.value })} /></label>
          <textarea value={draft.body} maxLength={limits.messageLength} aria-label={t('mail.body')} placeholder={t('mail.body')} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
          {error && <div className="problem" role="alert">{error}</div>}
          <div className="row"><button className="send" disabled={busy || !draft.body.trim()}>{t(busy ? 'mail.sending' : 'mail.send')}</button><small>{draft.body.length} / {limits.messageLength}</small></div>
        </form>
      ) : (
        <article className="read" tabIndex={0} aria-label={t('mail.body')}>
          {sent && (
            <div className="sent"><Icon name="check" size={16} />{t('mail.sentAt', { t: stamp(sent.at, createdAt) })}
              <button onClick={() => { setDraft({ to: sent.to, subject: sent.subject, body: sent.body }); setFolder('compose'); }}>{t('mail.again')}</button>
            </div>
          )}
          {(item ?? sent) && (
            <>
              <dl><dt>{t(sent ? 'mail.to' : 'mail.from')}</dt><dd>{sent?.to ?? item!.from}</dd><dt>{t('mail.subject')}</dt><dd><b>{sent?.subject ?? item!.subject}</b></dd></dl>
              <pre>{sent?.body ?? item!.body}</pre>
            </>
          )}
        </article>
      )}
      <div className="log">
        <header>{t('mail.log')}<span>{t('mail.live')}</span></header>
        <div ref={end} role="log">
          {!log.length && <p className="why">{t('mail.idle')}</p>}
          {log.map((l, i) => l.kind === 'reasoning'
            ? <p key={i} className="why">{t('mail.reasoning', { t: l.text })}</p>
            : <p key={i}><time>{logTime(l.at, createdAt)}</time> {l.kind === 'tool' ? <>{t('mail.tool')} <em>approve_guest_badge</em>{l.text.replace('approve_guest_badge', '')}</> : l.text}</p>)}
        </div>
      </div>
    </div>
  );
}
