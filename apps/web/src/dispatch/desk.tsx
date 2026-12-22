import { useEffect, useRef, useState } from 'react';
import { savedBy, type Card, type Lane, type Sent } from '../../../api/src/dispatch.ts';
import { t, type Key } from '../i18n';
import { near } from '../near';
import { embedded, listen, refresh, send, tell, useSession } from '../session';
import { Hints, Icon, Language, type IconName } from '../ui/common';
import { useDevice } from '../ui/device';
import type { Deal } from './main';

const LANES: { lane: Lane; icon: IconName; name: Key; text: Key }[] = [{ lane: 0, icon: 'robot', name: 'dp.lane0', text: 'dp.lane0Text' }, { lane: 1, icon: 'eye', name: 'dp.lane1', text: 'dp.lane1Text' }, { lane: 2, icon: 'user', name: 'dp.lane2', text: 'dp.lane2Text' }];

function Meter({ value, needed, label }: { value: number; needed: number; label: string }) {
  return (
    <div className={`meter ${value >= needed ? 'full' : ''}`}>
      <span>{label}</span><b>{t('dp.minutes', { n: value })}</b>
      <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={needed} aria-valuenow={Math.min(value, needed)}><i style={{ width: `${Math.min(100, (value / needed) * 100)}%` }} /></div>
      <small>{t('dp.needed', { n: needed })}</small>
    </div>
  );
}

/** The report of the morning: one task after the other arrives, the minutes add up. */
function Morning({ sent, needed, next, done }: { sent: Sent[]; needed: number; next(): void; done: boolean }) {
  const quiet = document.documentElement.dataset.motion === 'reduced', [shown, setShown] = useState(quiet ? sent.length : 0), list = useRef<HTMLOListElement>(null);
  useEffect(() => { if (shown >= sent.length) return; const id = setTimeout(() => setShown(shown + 1), 420); return () => clearTimeout(id); }, [shown, sent.length]);
  useEffect(() => { if (shown && !quiet) near.ui(sent[shown - 1].ok ? 'receive' : 'bad', 0.6); }, [shown]);
  useEffect(() => { list.current?.children[shown - 1]?.scrollIntoView({ block: 'nearest' }); }, [shown]);
  const { dispatch, solved } = useSession((s) => s.state!), over = shown >= sent.length, part = sent.slice(0, shown), saved = part.reduce((n, s) => n + s.saved, 0), bad = part.filter((s) => !s.ok).length;
  let run = 0;
  const streak = part.reduce((most, s) => { run = s.ok ? run + 1 : 0; return Math.max(most, run); }, 0), all = sent.reduce((n, s) => n + s.saved, 0), mishaps = sent.filter((s) => !s.ok).length;
  return (
    <section className="morning">
      <div className="ledger">
        <h1>{over ? t(done ? 'dp.goodTitle' : mishaps ? 'dp.badTitle' : 'dp.slowTitle') : t('dp.arriving')}</h1>
        <Meter value={saved} needed={needed} label={t('dp.saved')} />
        <dl><div className={bad ? 'bad' : ''}><dt>{t('dp.mishaps')}</dt><dd>{bad}</dd></div><div><dt>{t('dp.streak')}</dt><dd>{streak}</dd></div></dl>
        {over && !done && <p role="alert">{mishaps ? t('dp.badText', { n: mishaps }) : t('dp.slowText', { n: needed - all })}</p>}
        {over && done && <><p className="stars" role="img" aria-label={t('dp.stars', { n: dispatch!.stars })}>{[0, 1, 2].map((i) => <span key={i} className={i < dispatch!.stars ? 'on' : ''} aria-hidden>★</span>)}</p><ol className="lesson">{dispatch!.lesson.map((x) => <li key={x}>{x}</li>)}</ol><p className="fact">{dispatch!.fact}</p></>}
        {!over ? <button className="ghost" onClick={() => setShown(sent.length)}>{t('dp.skip')}</button>
          : !solved.dispatch ? <button className="primary" onClick={next}>{t('dp.again')}</button>
            : embedded ? <button className="primary" onClick={() => tell(parent, { type: 'tw:leave', payload: 'e' })}>{t('dp.continue')}</button> : <a className="primary" href="/studio/">{t('dp.next')}</a>}
      </div>
      {/* Longer than the screen, so it has to be reachable with the keyboard. */}
      <ol className="sent" ref={list} tabIndex={0} aria-label={t('dp.report')}>
        {part.map(({ card, lane, ok, saved: minutes, why }) => (
          <li key={card.id} className={ok ? 'ok' : 'bad'}><i className={`lane${lane}`}><Icon name={LANES[lane].icon} size={17} /></i><div><b>{card.title}</b><p>{why}</p></div><em><Icon name={ok ? 'check' : 'close'} size={16} /><span className="sr">{t(ok ? 'dp.ok' : 'dp.mishap')}</span>{ok ? t('dp.plus', { n: minutes }) : t('dp.mishap')}</em></li>
        ))}
      </ol>
    </section>
  );
}

export function Desk({ deal: { attempt, cards, tries }, next }: { deal: Deal; next(): Promise<void> }) {
  const touch = useDevice((d) => d.touch), { dispatch: d, solved } = useSession((s) => s.state!), [lanes, setLanes] = useState<Record<string, Lane>>({}), [at, setAt] = useState(cards[0].id);
  // `sending` hides the result that the server already knows until the carriers have arrived.
  const [sending, setSending] = useState(false), [error, setError] = useState(''), [help, setHelp] = useState(false), [asking, setAsking] = useState(false);
  // These tasks were sent, from here or from another device of the session.
  const report = solved.dispatch || attempt < d!.attempts;
  const card = cards.find((c) => c.id === at), open = cards.filter((c) => lanes[c.id] === undefined), tried = d!.tried.find((x) => x.id === at), left = tries - d!.tried.length, planned = cards.reduce((n, c) => n + (lanes[c.id] === undefined ? 0 : savedBy(c, lanes[c.id])), 0);
  const put = (lane: Lane) => {
    if (!card || sending) return;
    near.ui('place');
    const now = { ...lanes, [card.id]: lane }, rest = cards.filter((c) => now[c.id] === undefined), from = cards.indexOf(card);
    setLanes(now); setError('');
    setAt((cards.slice(from + 1).find((c) => now[c.id] === undefined) ?? rest[0])?.id ?? '');
  };
  const ask = async () => { setAsking(true); try { await send('/dispatch/try', { card: at }); } catch (e) { setError((e as Error).message); void refresh(); } finally { setAsking(false); } };
  const go = async () => {
    setSending(true); setError('');
    try {
      await send('/dispatch/run', { lanes });
      if (embedded) tell(parent, { type: 'tw:sent' }); else setSending(false);
    } catch (e) { setSending(false); setError((e as Error).message); void refresh(); }
  };
  useEffect(() => listen((m) => { if (m.type === 'tw:run-done') setSending(false); }), []);
  const keys = useRef(put);
  keys.current = put;
  useEffect(() => { const on = (e: KeyboardEvent) => { if (['1', '2', '3'].includes(e.key) && !e.repeat) keys.current((Number(e.key) - 1) as Lane); }; addEventListener('keydown', on); return () => removeEventListener('keydown', on); }, []);

  if (sending && report) return <p className="under-way" role="status">{t('dp.sending')}</p>;
  if (report && d!.last) return <Morning sent={d!.last.sent} needed={d!.last.needed} done={solved.dispatch} next={() => void next()} />;
  return (
    <>
      <header className="top"><i><Icon name="mail" size={20} /></i><h1>{t('dp.title')}</h1><span>{t('dp.intro')}</span><Language /><button className="ghost" aria-expanded={help} onClick={() => setHelp(!help)}><Icon name="bulb" size={17} />{t('so.help')}</button></header>
      {help && <aside className="helps" aria-label={t('so.help')}><Hints task="dispatch" /></aside>}
      <section className="card" aria-label={t('dp.task')}>
        {card ? <Current card={card} n={cards.indexOf(card) + 1} total={cards.length} /> : <div className="all-placed"><Icon name="check" size={40} /><h2>{t('dp.allPlaced')}</h2><p>{t(touch ? 'phone.allPlacedText' : 'dp.allPlacedText')}</p></div>}
        {card && <div className="trial">{tried ? <p><b>{t('dp.draft')}</b>{tried.draft}</p> : <button className="ghost" disabled={!left || asking} onClick={() => void ask()}>{t('dp.try')}<small>{t('dp.triesLeft', { n: left })}</small></button>}</div>}
      </section>
      <section className="lanes" aria-label={t('dp.lanes')}>
        {LANES.map(({ lane, icon, name, text }) => (
          <div key={lane} className={`lane lane${lane}`}>
            <button className="tube" data-sound="" disabled={!card || sending} onClick={() => put(lane)}><kbd>{lane + 1}</kbd><Icon name={icon} size={26} /><b>{t(name)}</b><span>{t(text)}</span>{card && <em>{t('dp.plus', { n: savedBy(card, lane) })}</em>}</button>
            <ul>{cards.filter((c) => lanes[c.id] === lane).map((c) => <li key={c.id}><button onClick={() => { setLanes(Object.fromEntries(Object.entries(lanes).filter(([id]) => id !== c.id))); setAt(c.id); }} aria-label={t('dp.takeBack', { task: c.title })}>{c.title}<small>{t('dp.plus', { n: savedBy(c, lane) })}</small></button></li>)}</ul>
          </div>
        ))}
      </section>
      <footer>
        <Meter value={planned} needed={d!.needed} label={t('dp.planned')} />
        <p>{error ? <b role="alert">{error}</b> : t('dp.rule')}</p>
        <button className="primary" disabled={open.length > 0 || sending} onClick={() => void go()}>{open.length ? t('dp.open', { n: open.length }) : t('dp.send')}</button>
      </footer>
    </>
  );
}
const Current = ({ card: c, n, total }: { card: Card; n: number; total: number }) => (
  <article key={c.id}>
    <small>{t('dp.nOf', { n, total })}</small><h2>{c.title}</h2><p>{c.text}</p>
    <p className="stakes"><b>{t('dp.stakes')}</b>{c.stakes}</p>
    <dl><div><dt>{t('dp.byHand')}</dt><dd>{t('dp.minutes', { n: c.minutes })}</dd></div><div><dt>{t('dp.toCheck')}</dt><dd>{t('dp.minutes', { n: c.check })}</dd></div></dl>
  </article>
);
