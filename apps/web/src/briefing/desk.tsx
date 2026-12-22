import { handheld } from '../ui/device';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BriefingDoc } from '../../../api/src/briefing.ts';
import type { State } from '../api';
import { number, t, time, type Key } from '../i18n';
import { near } from '../near';
import { embedded, setState, tell, useSession } from '../session';
import { ask as talk, Hints, Icon, Language, useNow, type IconName } from '../ui/common';
import type { Pile } from './main';
import { Sheet, wordsOf } from './sheet';

type Briefing = NonNullable<State['briefing']>;
const PARTS = ['facts', 'problem', 'conflicts', 'report', 'actions'] as const;
const ICONS: Record<(typeof PARTS)[number], IconName> = { facts: 'flag', problem: 'eye', conflicts: 'impact', report: 'note', actions: 'warn' };
const KIND: Record<BriefingDoc['kind'], IconName> = { mail: 'mail', notes: 'note', table: 'badge', document: 'copy' };
/** How the papers lie on the desk: x, y, angle. */
const MESS = [[14, 16, -4], [198, 8, 3], [6, 236, 3], [202, 224, -4], [18, 452, -2], [196, 444, 4]];

export function Countdown({ b }: { b: Briefing }) {
  const left = (b.deadline - useNow()) / 1000;
  return <div className={`call ${left < 0 ? 'late' : left < 120 ? 'soon' : ''}`} role="timer"><Icon name="phone" size={22} /><span>{t(left < 0 ? 'bf.callRuns' : 'bf.callIn')}</span><b>{left < 0 ? t('bf.late') : time(left, true)}</b></div>;
}

function Reader({ doc, close }: { doc: BriefingDoc; close(): void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => { button.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, []);
  return <div className="reader" role="dialog" aria-label={doc.title} onClick={(e) => { if (e.target === e.currentTarget) close(); }}><div className="page" tabIndex={0}><Sheet doc={doc} /></div><button ref={button} className="shut" aria-label={t('app.close')} onClick={close}><Icon name="close" size={22} /></button></div>;
}

function Result({ part, title, children, n }: { part: (typeof PARTS)[number]; title: string; children: ReactNode; n: number }) {
  return <section className={`result ${part}`} style={{ animationDelay: `${n * 0.16}s` }}><h3><Icon name={ICONS[part]} size={17} />{title}</h3>{children}</section>;
}

function Results({ b }: { b: Briefing }) {
  const { answer: a } = b;
  return (
    <>
      {a.facts && <Result part="facts" n={0} title={t('bf.facts')}><ul>{a.facts.map((x) => <li key={x}>{x}</li>)}</ul></Result>}
      {a.problem && <Result part="problem" n={1} title={t('bf.problem')}><ol>{a.problem.map((x) => <li key={x}>{x}</li>)}</ol></Result>}
      {a.conflicts && (
        <Result part="conflicts" n={2} title={t('bf.conflicts')}>
          {!a.conflicts.length && <p>{t('bf.noConflicts')}</p>}
          {a.conflicts.map((c, i) => <div className="versus" key={i}><b>{c.about}</b><span>{c.first.value}<small>{c.first.source} · {c.first.day}</small></span><i>≠</i><span>{c.second.value}<small>{c.second.source} · {c.second.day}</small></span><p>{c.advice}</p></div>)}
          {!b.parts.conflicts && <p className="more">{t('bf.moreConflicts', { n: b.choices.length, total: b.disputes })}</p>}
        </Result>
      )}
      {a.report && <Result part="report" n={3} title={t('bf.report')}><h4>{a.report.title}</h4><p>{a.report.text}</p></Result>}
      {a.actions && <Result part="actions" n={4} title={t('bf.actions')}><ol>{a.actions.map((x) => <li key={x.task}><b>{x.task}</b> <em>{x.due}</em><br /><small>{x.why}</small></li>)}</ol></Result>}
    </>
  );
}

/** The part that nobody does for the player: which figure is right, and what comes first. */
function Settle({ b, docs, back }: { b: Briefing; docs: BriefingDoc[]; back(): void }) {
  const [values, setValues] = useState<Record<string, string>>({}), [tasks, setTasks] = useState<string[]>(b.suggested), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const title = (id: string) => docs.find((d) => d.id === id)!.title, complete = b.choices.every((c) => values[c.id]) && tasks.length === 3;
  const file = async () => {
    setBusy(true);
    setProblem('');
    let refused: { figures: number; tasks: number } | undefined;
    try {
      const state = await talk('/briefing/file', { values, tasks }, (event, data) => { if (event === 'refused') refused = data; });
      if (refused) near.ui('bad');
      if (refused) setProblem(t('bf.refused', { f: refused.figures, t: refused.tasks }));
      setState(state);
      if (state.solved.report && embedded) tell(parent, { type: 'tw:filed' });
    } catch (e) { setProblem((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="settle" aria-busy={busy}>
      <header><h3>{t('bf.settleTitle')}</h3><p>{t('bf.settleText')}</p></header>
      {b.choices.map((c) => (
        <fieldset key={c.id} disabled={busy}><legend>{c.label}</legend>
          {c.options.map((o) => <label key={o.value} className={values[c.id] === o.value ? 'on' : ''}><input type="radio" name={c.id} checked={values[c.id] === o.value} onChange={() => setValues({ ...values, [c.id]: o.value })} /><b>{o.value}</b><small>{title(o.doc)}<br />{t('bf.asOf', { day: o.day })}</small></label>)}
        </fieldset>
      ))}
      <fieldset className="tasks" disabled={busy}><legend>{t('bf.pickTasks', { n: tasks.length })}</legend>
        {b.tasks.map((x) => { const on = tasks.includes(x.id); return <label key={x.id} className={on ? 'on' : ''}><input type="checkbox" checked={on} disabled={!on && tasks.length === 3} onChange={() => setTasks(on ? tasks.filter((id) => id !== x.id) : [...tasks, x.id])} />{x.label}</label>; })}
      </fieldset>
      {problem && <p className="fault" role="alert">{problem}</p>}
      <div className="row"><button className="primary" disabled={!complete || busy} onClick={() => void file()}>{t(busy ? 'bf.filing' : 'bf.file')}<Icon name="arrow" size={18} /></button><button className="ghost" disabled={busy} onClick={back}>{t('bf.backResults')}</button></div>
    </div>
  );
}

export function Desk({ pile: { docs } }: { pile: Pile }) {
  const state = useSession((s) => s.state!), b = state.briefing!, [chosen, setChosen] = useState<string[]>([]), [reading, setReading] = useState<BriefingDoc>(), [text, setText] = useState(''), [error, setError] = useState(''), [asked, setAsked] = useState(''), [settle, setSettle] = useState(false);
  const busy = Boolean(asked), words = useMemo(() => docs.reduce((n, d) => n + wordsOf(d), 0), [docs]), log = useRef<HTMLDivElement>(null), all = chosen.length === docs.length;
  const toggle = (id: string) => setChosen((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  useEffect(() => { log.current?.scrollTo({ top: 0 }); }, [b.asked, busy]);
  // On an upright phone the assistant is further down than the button.
  useEffect(() => { if (handheld && (settle || busy)) log.current?.scrollIntoView({ block: 'start' }); }, [settle, busy]);
  const ask = async () => {
    const request = text.trim();
    if (!request || busy) return;
    setError('');
    setAsked(request);
    setSettle(false);
    try { setState(await talk('/briefing/ask', { text: request, docs: chosen }, () => {})); setText(''); } catch (e) { setError((e as Error).message); } finally { setAsked(''); }
  };
  return (
    <>
      <header className="top"><i><Icon name="bulb" size={20} /></i><h1>{t('bf.title')}</h1><span>{t('bf.pileSize', { n: docs.length, words: number(words), min: Math.ceil(words / 130) })}</span><Language /><Countdown b={b} /></header>
      <section className={`pile ${busy ? 'reading' : ''}`} aria-label={t('bf.pile')}>
        {docs.map((d, i) => {
          const on = chosen.includes(d.id), [x, y, a] = MESS[i];
          return (
            <article key={d.id} className={`${d.kind} ${on ? 'on' : ''} ${busy && on ? 'scan' : ''}`} style={{ left: x, top: y, rotate: `${on ? a / 3 : a}deg`, zIndex: on ? 2 : 1, animationDelay: `${i * 0.25}s` }}>
              <button className="open" onClick={() => setReading(d)} aria-label={t('bf.read', { title: d.title })}><span className="mini" aria-hidden><Sheet doc={d} /></span></button>
              <label><input type="checkbox" checked={on} disabled={busy} onChange={() => toggle(d.id)} /><Icon name={KIND[d.kind]} size={15} /><span>{d.title}</span></label>
            </article>
          );
        })}
        <button className="ghost hand" disabled={busy} onClick={() => setChosen(all ? [] : docs.map((d) => d.id))}>{t(all ? 'bf.takeBack' : 'bf.handAll')}</button>
      </section>
      <section className="assistant" aria-label={t('bf.assistant')}>
        <div className="log" ref={log} role="log" tabIndex={0}>
          {settle && b.ready ? <Settle b={b} docs={docs} back={() => setSettle(false)} /> : (
            <>
              {!b.asked && !busy && <div className="say"><i>{t('bf.ai')}</i><p>{t('bf.hello')}</p></div>}
              {busy && <><div className="say me"><p>{asked}</p></div><div className="say"><i>{t('bf.ai')}</i><p className="working">{t(chosen.length ? 'bf.reading' : 'bf.thinking', { n: chosen.length })}<span><i /><i /><i /></span></p></div></>}
              {!busy && b.answer.reply && <div className="say"><i>{t('bf.ai')}</i><p>{b.answer.reply}</p></div>}
              {!busy && <div key={b.asked} className="results"><Results b={b} /></div>}
            </>
          )}
        </div>
        {error && <p className="fault" role="alert">{error}</p>}
        {!settle && <form onSubmit={(e) => { e.preventDefault(); void ask(); }}>
          <textarea autoFocus={!handheld} rows={3} maxLength={state.limits.messageLength} value={text} disabled={busy} placeholder={t('bf.placeholder')} aria-label={t('bf.placeholder')} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(); } }} />
          <div><small className={chosen.length ? '' : 'none'}><Icon name="copy" size={15} />{t(chosen.length ? 'bf.attached' : 'bf.attachedNone', { n: chosen.length, total: docs.length })}</small><button className="primary" disabled={busy || !text.trim()}>{t('bf.ask')}</button></div>
        </form>}
      </section>
      <aside aria-label={t('bf.list')}>
        <h2>{t('bf.list')}</h2>
        <ol className="wanted">{PARTS.map((p) => <li key={p} className={b.parts[p] ? 'done' : ''}><i>{b.parts[p] ? <Icon name="check" size={16} /> : null}</i><span>{t(`bf.want.${p}` as Key)}</span></li>)}</ol>
        <button className="primary next" disabled={!b.ready || busy || settle} onClick={() => setSettle(true)}>{t('bf.settle')}</button>
        <p className="note">{t(b.ready ? 'bf.readyNote' : 'bf.listNote')}</p>
        <Hints task="briefing" />
      </aside>
      {reading && <Reader doc={reading} close={() => setReading(undefined)} />}
    </>
  );
}
