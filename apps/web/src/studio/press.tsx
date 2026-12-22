import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Feature, Mark, Poster } from '../../../api/src/posters.ts';
import { stream, type State } from '../api';
import { drawBlank, drawPoster } from '../engine/poster-art';
import { t, type Key } from '../i18n';
import { announce, embedded, listen, send, setState, tell, useSession } from '../session';
import { Hints, Icon, Language, type IconName } from '../ui/common';

type Commission = NonNullable<State['studio']>['commissions'][number];
const MARKS: Record<Mark, { icon: IconName; text: Key }> = { match: { icon: 'check', text: 'st.match' }, guess: { icon: 'chat', text: 'st.guess' }, other: { icon: 'close', text: 'st.other' } };
const say = (p: Poster) => t('st.poster', { count: t(`st.${p.count}`), subject: t(`st.${p.subject}`), colour: t(`st.${p.colour}`), sky: t(`st.${p.sky}`), look: t(`st.${p.look}`), place: t(`st.${p.place}`), edge: t(`st.edge.${p.edge}`), word: p.word });

/** A sheet of 2 by 3. Without a poster it is empty. */
function Sheet({ poster, width, label, blank }: { poster?: Poster; width: number; label: string; blank?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!, c = el.getContext('2d')!, k = Math.min(2, Math.max(1, devicePixelRatio));
    el.width = width * k; el.height = width * 1.5 * k;
    if (poster) drawPoster(c, el.width, el.height, poster); else drawBlank(c, el.width, el.height, blank);
  }, [poster, width, blank]);
  return <canvas ref={canvas} style={{ width, height: width * 1.5 }} role="img" aria-label={poster ? `${label}: ${say(poster)}` : label} />;
}
const Stars = ({ n }: { n: number }) => <span className="stars" role="img" aria-label={t('st.stars', { n })}>{[0, 1, 2].map((i) => <i key={i} className={i < n ? 'on' : ''}>★</i>)}</span>;

function Order({ limit, busy, print, label, hint }: { limit: number; busy: boolean; label: Key; hint: Key; print(text: string): Promise<boolean> }) {
  const [text, setText] = useState(''), submit = async (e?: FormEvent) => { e?.preventDefault(); if (text.trim() && !busy && await print(text.trim())) setText(''); };
  return (
    <form className="order" onSubmit={(e) => void submit(e)}>
      <label htmlFor="order">{t(label)}</label>
      <textarea id="order" value={text} maxLength={limit} rows={4} placeholder={t(hint)} disabled={busy} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void submit(); } }} />
      <div><small className={text.length > limit * 0.9 ? 'near' : ''}>{t('st.count', { n: text.length, total: limit })}</small><button className="primary" disabled={busy || !text.trim()}>{t(busy ? 'st.printing' : 'st.print')}</button></div>
    </form>
  );
}

function Marks({ c }: { c: Commission }) {
  return (
    <ul className="marks" aria-label={t('st.marks')}>
      {c.features.map((f: Feature) => { const m = c.last?.marks[f]; return <li key={f} className={m ?? ''}>{m ? <Icon name={MARKS[m].icon} size={16} /> : <i />}<b>{t(`st.part.${f}`)}</b>{m && <span>{t(MARKS[m].text)}</span>}</li>; })}
    </ul>
  );
}

export function Press() {
  const { studio, solved } = useSession((s) => s.state!), { commissions, total, free } = studio!, first = commissions.findIndex((c) => !c.done);
  // The finished poster stays until the player goes on, although the server already waits for the next one.
  const [at, setAt] = useState(first < 0 ? commissions.length : first), [busy, setBusy] = useState(false), [error, setError] = useState(''), [help, setHelp] = useState(false), rolling = useRef<() => void>(undefined);
  useEffect(() => listen((m) => { if (m.type === 'tw:run-done') rolling.current?.(); }), []);
  const print = async (text: string) => {
    setBusy(true); setError('');
    try {
      const state = await stream('/studio/print', { text }, () => {});
      // In the game the press runs first; the sheet is shown when it comes out.
      if (embedded) { const done = new Promise<void>((r) => { rolling.current = r; setTimeout(r, 9000); }); tell(parent, { type: 'tw:print', payload: JSON.stringify(state.studio!.commissions[at]?.last?.poster ?? state.studio!.free?.poster ?? null) }); await done; }
      setState(state);
      announce();
      return true;
    } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  };
  const top = <header className="top"><i><Icon name="printer" size={20} /></i><h1>{t('st.title')}</h1><span>{t('st.intro')}</span><Language /><ol>{Array.from({ length: total }, (_, i) => <li key={i} aria-current={i === at ? 'step' : undefined}><b>{i + 1}</b><Stars n={commissions[i]?.stars ?? 0} /></li>)}</ol><button className="ghost" aria-expanded={help} onClick={() => setHelp(!help)}><Icon name="bulb" size={17} />{t('so.help')}</button></header>;
  const helps = help && <aside className="helps" aria-label={t('so.help')}><Hints task="studio" /></aside>;

  if (at >= total && solved.studio) return (
    <>
      {top}{helps}
      <section className="gallery">
        <div className="wall">{commissions.map((c, i) => <figure key={i}><Sheet poster={c.target} width={196} label={t('st.done', { n: i + 1 })} /><figcaption><Stars n={c.stars} />{t(c.prints === 1 ? 'st.onePrint' : 'st.prints', { n: c.prints })}</figcaption></figure>)}</div>
        <h2>{t('st.doneTitle')}</h2>
        <ol className="lesson">{studio!.lesson.map((x) => <li key={x}>{x}</li>)}</ol>
        {embedded ? <button className="primary" onClick={() => tell(parent, { type: 'tw:leave', payload: 'e' })}>{t('st.continue')}</button> : <button className="primary" onClick={() => send('/continue').then(() => location.assign('/'), (e: Error) => setError(e.message))}>{t('st.next')}</button>}
      </section>
      <section className="own">
        <h2>{t('st.own')}<small>{t('st.ownNote')}</small></h2>
        <Sheet poster={free?.poster} width={236} label={t('st.own')} blank={t('st.empty')} />
        <Order limit={commissions[0].limit} busy={busy} print={print} label="st.ownOrder" hint="st.placeholder" />
        {error && <p role="alert">{error}</p>}
      </section>
    </>
  );
  const c = commissions[Math.min(at, commissions.length - 1)], open = c.features.filter((f: Feature) => c.last && c.last.marks[f] !== 'match').length;
  return (
    <>
      {top}{helps}
      <figure className="wanted"><figcaption>{t('st.wanted', { n: at + 1, total })}</figcaption><Sheet poster={c.target} width={420} label={t('st.wantedLabel')} /></figure>
      <figure className={`print ${busy ? 'busy' : ''} ${c.done ? 'done' : ''}`}><figcaption>{c.prints ? t('st.printN', { n: c.prints }) : t('st.noPrint')}</figcaption><Sheet poster={c.last?.poster} width={420} label={t('st.printLabel')} blank={t('st.empty')} />{c.done && !busy && <strong>{t('st.stamp')}</strong>}</figure>
      <section className="desk">
        {c.done && !busy ? <div className="matched"><Stars n={c.stars} /><h2>{t('st.matched')}</h2><p>{t(c.prints === 1 ? 'st.onePrint' : 'st.prints', { n: c.prints })}</p><button className="primary" autoFocus onClick={() => setAt(at + 1)}>{t(at + 1 < total ? 'st.nextPoster' : 'st.finish')}</button></div>
          : <Order key={at} limit={c.limit} busy={busy} print={print} label={c.prints ? 'st.orderNext' : 'st.order'} hint={c.prints ? 'st.placeholderNext' : 'st.placeholder'} />}
        <Marks c={c} />
        <p role="status">{error ? <b>{error}</b> : c.last && !c.done && !busy ? t(open === 1 ? 'st.openOne' : 'st.open', { n: open }) : t('st.rule')}</p>
      </section>
    </>
  );
}
