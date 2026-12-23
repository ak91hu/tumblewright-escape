import { useEffect, useRef, useState, type FormEvent } from 'react';
import { forbidden } from '../../../api/src/canteen.ts';
import type { State } from '../api';
import { t, type Key } from '../i18n';
import { near } from '../near';
import { announce, embedded, listen, send, setState, tell, useSession } from '../session';
import { ask, Hints, Icon, Language } from '../ui/common';

type Card = NonNullable<State['canteen']>['cards'][number];
type Mood = 'wait' | 'think' | 'wrong' | 'happy';

const Stars = ({ n }: { n: number }) => <span className="stars" aria-hidden>{[0, 1, 2].map((i) => <i key={i} className={i < n ? 'on' : ''}>★</i>)}</span>;

/** The screen of the robot: two eyes and a mouth. */
const Face = ({ mood }: { mood: Mood }) => (
  <svg className={`face ${mood}`} viewBox="0 0 220 150" aria-hidden>
    <rect className="shell" x="4" y="4" width="212" height="142" rx="34" /><rect className="glass" x="17" y="17" width="186" height="116" rx="24" />
    <g className="eyes"><rect x="62" y="48" width="22" height="34" rx="11" /><rect x="136" y="48" width="22" height="34" rx="11" /></g>
    <path className="mouth" d={mood === 'happy' ? 'M84 96q26 24 52 0' : mood === 'wrong' ? 'M88 106q22-14 44 0' : mood === 'think' ? 'M98 102h24' : 'M90 98q20 12 40 0'} />
  </svg>
);

/** The card with the word and what must not be said. What the sentence uses anyway lights up. */
function Word({ card, n, total, text, busy, swap }: { card: Card; n: number; total: number; text: string; busy: boolean; swap(): void }) {
  return (
    <section className={`word ${card.done ? 'done' : ''}`} key={card.word} aria-label={t('ct.card', { n, total })}>
      <small>{t('ct.card', { n, total })}</small>
      <h2>{card.word}</h2>
      <p>{t('ct.without')}</p>
      <ul>{card.banned.map((b, i) => <li key={b} className={forbidden(text, card.stems[i].split('/')[0], card.stems[i].split('/')) ? 'said' : ''}><Icon name="close" size={15} />{b}</li>)}</ul>
      {card.swap && <button type="button" className="ghost" disabled={busy} onClick={swap}><Icon name="replay" size={16} />{t('ct.swap')}<small>{t('ct.swapCost')}</small></button>}
    </section>
  );
}

/** One round field for each word; a guessed word leaves a stamp. */
const Stamps = ({ cards, total, at }: { cards: Card[]; total: number; at: number }) => (
  <section className="stamps">
    <h2>{t('ct.stamps')}</h2>
    <ol>{Array.from({ length: total }, (_, i) => { const c = cards[i], done = Boolean(c?.done); return <li key={i} className={done ? 'done' : ''} aria-current={i === at ? 'step' : undefined} role="img" aria-label={done ? t('ct.stamp', { n: i + 1, s: c.stars }) : t('ct.open', { n: i + 1 })}><b aria-hidden>{done ? <Icon name="robot" size={30} /> : i + 1}</b><Stars n={c?.stars ?? 0} /></li>; })}</ol>
  </section>
);

/** The board: three thoughts of the robot, the surest on top. */
function Board({ card, busy }: { card: Card; busy: boolean }) {
  const { last, tries } = card;
  return (
    <section className={`board ${busy ? 'busy' : ''}`} aria-label={t('ct.guesses')}>
      <h2>{t('ct.guesses')}</h2>
      {!last && !busy ? <p>{t('ct.none')}</p> : (
        <ol key={tries}>{[0, 1, 2].map((i) => { const g = busy ? undefined : last?.guesses[i]; return <li key={i} className={card.done && i === last?.hit && !busy ? 'hit' : ''} aria-label={g ? t('ct.sure', { word: g.word, n: g.sure }) : undefined}><b>{g?.word ?? ' '}</b><i><u style={{ width: `${g?.sure ?? 0}%` }} /></i><span>{g ? `${g.sure} %` : ''}</span></li>; })}</ol>
      )}
    </section>
  );
}

export function Counter() {
  const { canteen, solved } = useSession((s) => s.state!), { cards, total, limit, lenient, stars, lesson } = canteen!, first = cards.findIndex((c) => !c.done);
  // A guessed word stays until the player goes on, although the server has the next card ready.
  const [at, setAt] = useState(first < 0 ? total : first), [text, setText] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [help, setHelp] = useState(false), turned = useRef<() => void>(undefined), field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => listen((m) => { if (m.type === 'tw:run-done') turned.current?.(); }), []);
  const card = cards[Math.min(at, cards.length - 1)], bad = forbidden(text, card.word, card.stems);
  const say = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy || bad || !text.trim()) return;
    setBusy(true); setError('');
    try {
      const state = await ask('/canteen/say', { text: text.trim() }, () => {}), last = state.canteen!.cards[at].last!;
      // In the game the guesses first rattle across the big board over the counter.
      if (embedded) { const done = new Promise<void>((r) => { turned.current = r; setTimeout(r, 9000); }); tell(parent, { type: 'tw:guess', payload: JSON.stringify({ guesses: last.guesses, hit: state.canteen!.cards[at].done ? last.hit : -1 }) }); await done; }
      setState(state);
      announce();
      near.ui(state.canteen!.cards[at].done ? 'good' : 'bad');
      setText('');
    } catch (x) { setError((x as Error).message); } finally { setBusy(false); setTimeout(() => field.current?.focus()); }
  };
  const swap = () => { setBusy(true); setError(''); send('/canteen/swap').then(() => setText(''), (x: Error) => setError(x.message)).finally(() => setBusy(false)); };
  const top = <header className="top"><i><Icon name="chat" size={20} /></i><h1>{t('ct.title')}</h1><span>{t('ct.intro')}</span><Language /><button type="button" className="ghost" aria-expanded={help} onClick={() => setHelp(!help)}><Icon name="bulb" size={17} />{t('so.help')}</button></header>;
  const helps = help && <aside className="helps" aria-label={t('so.help')}><Hints task="canteen" /></aside>;

  if (at >= total && solved.canteen) return (
    <>
      {top}{helps}
      <section className="full">
        <div className="robot"><Face mood="happy" /><div><h2>{t('ct.doneTitle')}</h2><strong>{t('ct.total', { n: stars, total: total * 3 })}</strong></div></div>
        <Stamps cards={cards} total={total} at={-1} />
        <ol className="lesson">{lesson.map((x) => <li key={x}>{x}</li>)}</ol>
        {error && <p role="alert">{error}</p>}
        {embedded ? <button className="primary" autoFocus onClick={() => tell(parent, { type: 'tw:leave', payload: 'e' })}>{t('ct.continue')}</button> : <button className="primary" autoFocus onClick={() => send('/continue').then(() => location.assign('/'), (x: Error) => setError(x.message))}>{t('ct.toGame')}</button>}
      </section>
      <section className="yours"><h2>{t('ct.yours')}</h2><ul>{cards.map((c) => <li key={c.word}><b>{c.word}</b><q>{c.last!.clue}</q><Stars n={c.stars} /></li>)}</ul></section>
    </>
  );

  const { last, done, tries } = card, mood: Mood = busy ? 'think' : done ? 'happy' : last ? 'wrong' : 'wait', hello: Key = at === 0 ? 'ct.hello' : at === total - 1 ? 'ct.helloLast' : 'ct.helloNext';
  return (
    <>
      {top}{helps}
      <div className="left"><Word card={card} n={at + 1} total={total} text={text} busy={busy} swap={swap} /><Stamps cards={cards} total={total} at={at} /></div>
      <div className="robot"><Face mood={mood} /><p className="bubble" role="status">{busy ? t('ct.thinking') : last?.reply || t(hello)}</p></div>
      <Board card={card} busy={busy} />
      {done && !busy ? (
        <section className="guessed"><Stars n={card.stars} /><h2>{t('ct.guessed')}</h2><p>{t(tries === 1 ? 'ct.once' : 'ct.times', { n: tries })}</p><button className="primary" autoFocus onClick={() => setAt(at + 1)}>{t(at + 1 < total ? 'ct.next' : 'ct.finish')}</button></section>
      ) : (
        <form className={`say ${bad ? 'bad' : ''}`} onSubmit={(e) => void say(e)}>
          <label htmlFor="clue">{t(tries ? 'ct.orderNext' : 'ct.order')}</label>
          <textarea id="clue" ref={field} rows={2} value={text} maxLength={limit} disabled={busy} placeholder={t(tries ? 'ct.placeholderNext' : 'ct.placeholder')} aria-invalid={Boolean(bad)} aria-describedby="clue-note" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void say(); } }} />
          <div><small id="clue-note" role="status">{bad ? <b>{t('ct.forbidden', { word: bad })}</b> : error ? <b>{error}</b> : t('ct.count', { n: text.length, total: limit })}</small><button className="primary" disabled={busy || Boolean(bad) || !text.trim()}>{t(busy ? 'ct.saying' : 'ct.say')}</button></div>
        </form>
      )}
      <aside className="log">
        <h2>{t('ct.said')}</h2>
        {card.said.length > 0 && <ol>{card.said.map((s, i) => <li key={i}><q>{s.clue}</q><span><Icon name="robot" size={16} />{s.guess}</span></li>)}</ol>}
        {!done && !busy && <p className={last && last.hit > 0 ? 'warm' : ''}>{!last ? t('ct.rule') : last.hit > 0 ? t('ct.warm') : t('ct.cold', { word: last.guesses[0].word })}</p>}
        {!done && !busy && tries >= lenient - 1 && <p>{t('ct.lenient')}</p>}
      </aside>
    </>
  );
}
