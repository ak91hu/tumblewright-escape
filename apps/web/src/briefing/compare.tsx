import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { BriefingDoc } from '../../../api/src/briefing.ts';
import { t, time } from '../i18n';
import { embedded, send, useSession } from '../session';
import { Icon } from '../ui/common';
import type { Pile } from './main';
import { Sheet, wordsOf } from './sheet';

const count = (text: string) => text.split(/\s+/).filter((w) => /\w/.test(w)).length;
/** Corner and size of an element inside of the page, whatever its scale on the screen. */
const boxOf = (el: HTMLElement, root: HTMLElement) => { let x = 0, y = 0; for (let e: HTMLElement | null = el; e && e !== root; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft - (e === el ? 0 : e.scrollLeft); y += e.offsetTop - (e === el ? 0 : e.scrollTop); } return { x, y, w: el.offsetWidth, h: el.offsetHeight }; };

/** The pile on the left, the finished page on the right, and a line from every statement to the papers it comes from. */
export function Compare({ pile: { docs, marks } }: { pile: Pile }) {
  const state = useSession((s) => s.state!), b = state.briefing!, f = b.final!, [focus, setFocus] = useState<number>(), [reading, setReading] = useState<BriefingDoc>(), [lines, setLines] = useState<string[]>([]), [error, setError] = useState('');
  const root = useRef<HTMLDivElement>(null), papers = useRef(new Map<string, HTMLElement>()), parts = useRef<(HTMLElement | null)[]>([]);
  const before = useMemo(() => docs.reduce((n, d) => n + wordsOf(d), 0), [docs]), after = count([f.title, f.summary, ...f.sections.map((s) => s.text), ...f.next.map((n) => `${n.task} ${n.due}`)].join(' '));
  const from = focus === undefined ? undefined : f.sections[focus].from;
  useLayoutEffect(() => {
    if (focus === undefined) { setLines([]); return; }
    const to = boxOf(parts.current[focus]!, root.current!);
    setLines(f.sections[focus].from.flatMap((id) => { const el = papers.current.get(id); if (!el) return []; const p = boxOf(el, root.current!), [x0, y0, x1, y1] = [p.x + p.w, p.y + p.h / 2, to.x, to.y + to.h / 2]; return [`M${x0} ${y0} C${x0 + 120} ${y0}, ${x1 - 120} ${y1}, ${x1} ${y1}`]; }));
  }, [focus]);
  useEffect(() => { if (!reading) return; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setReading(undefined); } }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [reading]);
  return (
    <div className="compare" ref={root}>
      <header className="top"><i><Icon name="check" size={20} /></i><h1>{t('bf.doneTitle')}</h1>
        <dl>
          <div><dt>{t('bf.words')}</dt><dd>{before.toLocaleString('en-US')} <i>→</i> {after}</dd></div><div><dt>{t('bf.papers')}</dt><dd>{docs.length} <i>→</i> 1</dd></div>
          <div><dt>{t('bf.settled')}</dt><dd>{b.disputes}</dd></div><div><dt>{t('bf.requests')}</dt><dd>{b.asked}{b.star && <Icon name="star" size={18} />}</dd></div><div><dt>{t('bf.needed')}</dt><dd>{time((b.filedAt! - b.startedAt) / 1000, true)}</dd></div>
        </dl>
      </header>
      <h2 className="was">{t('bf.before')}</h2><h2 className="is">{t('bf.after')}</h2>
      <div className={`grid ${from ? 'focused' : ''}`}>
        {docs.map((d, i) => <button key={d.id} ref={(el) => { if (el) papers.current.set(d.id, el); }} className={`${d.kind} ${from?.includes(d.id) ? 'source' : ''}`} style={{ animationDelay: `${i * 0.09}s` }} onClick={() => setReading(d)} aria-label={t('bf.read', { title: d.title })}><span className="mini" aria-hidden><Sheet doc={d} marks={marks} /></span><b>{d.title}</b></button>)}
      </div>
      <article className="final" tabIndex={0} aria-label={t('bf.after')}>
        <header><span>Tumblewright</span><span>{t('bf.finalMeta')}</span></header>
        <h3>{f.title}</h3><p className="lead">{f.summary}</p>
        {f.sections.map((s, i) => (
          <section key={s.heading} ref={(el) => { parts.current[i] = el; }} tabIndex={0} className={focus === i ? 'on' : ''} onPointerEnter={() => setFocus(i)} onPointerLeave={() => setFocus(undefined)} onFocus={() => setFocus(i)} onBlur={() => setFocus(undefined)}>
            <h4>{s.heading}</h4><p>{s.text}</p><small>{t('bf.from', { list: s.from.map((id) => docs.find((d) => d.id === id)?.title).filter(Boolean).join(' · ') })}</small>
          </section>
        ))}
        <h4>{t('bf.actions')}</h4><ol>{f.next.map((n) => <li key={n.task}><span>{n.task}</span><b>{n.due}</b></li>)}</ol>
      </article>
      <svg className="threads" viewBox="0 0 1440 812" aria-hidden>{lines.map((d) => <path key={d} d={d} pathLength={1} />)}</svg>
      <p className="lesson">{t('bf.lesson')}</p>
      {!embedded && <button className="primary on" onClick={() => send('/continue').then(() => location.assign('/'), (e: Error) => setError(e.message))}>{t('bf.continue')}<Icon name="arrow" size={18} /></button>}
      {error && <p className="fault" role="alert">{error}</p>}
      {reading && <div className="reader" role="dialog" aria-label={reading.title} onClick={(e) => { if (e.target === e.currentTarget) setReading(undefined); }}><div className="page" tabIndex={0}><Sheet doc={reading} marks={marks} /></div><button className="shut" autoFocus aria-label={t('app.close')} onClick={() => setReading(undefined)}><Icon name="close" size={22} /></button></div>}
    </div>
  );
}
