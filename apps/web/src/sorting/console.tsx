import { judge, train, type Model, type Parcel, type Photo, type Verdict } from '@tumblewright/classifier';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '../api';
import { drawHeat, drawParcel, drawPixels } from '../engine/parcel-art';
import { t, type Key } from '../i18n';
import { near } from '../near';
import { embedded, listen, send, tell, useSession } from '../session';
import { Hints, Icon, Language } from '../ui/common';
import { useDevice } from '../ui/device';
import type { Stock } from './main';

const say = (p: Parcel, tag: string) => t('so.photo', { tag, mark: t(`so.${p.mark}`), tape: t(`so.${p.tape}`), card: t(`so.${p.card}`), mat: t(`so.${p.mat}`) });

/** A parcel from above. With a model it shows the few pixels that the machine gets, and which of them decided. */
function Picture({ parcel, width, model }: { parcel: Parcel; width: number; model?: Model }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!, c = el.getContext('2d')!;
    el.width = width * 2; el.height = (width * 4) / 3;
    if (model) { drawPixels(c, parcel, 0, 0, el.width); drawHeat(c, model, parcel, 0, 0, el.width); } else drawParcel(c, parcel, 0, 0, el.width);
  }, [parcel, width, model]);
  return <canvas ref={canvas} style={{ width, height: (width * 2) / 3 }} aria-hidden />;
}

function Card({ photo, act, disabled, click }: { photo: Photo; act: 'so.take' | 'so.put'; disabled: boolean; click(): void }) {
  const tag = t(`so.${photo.tag}`);
  return <button data-sound="place" className={`photo ${photo.tag}`} disabled={disabled} onClick={click} aria-label={`${t(act)} · ${say(photo, tag)}`}><Picture parcel={photo} width={128} /><b>{tag}</b></button>;
}

function Tested({ parcel, verdict: v, model, eye }: { parcel: Parcel; verdict?: Verdict; model?: Model; eye: boolean }) {
  return (
    <figure className={v ? (v.right ? 'right' : 'wrong') : ''}>
      <Picture parcel={parcel} width={156} model={eye ? model : undefined} />
      <figcaption>{v ? <><b className={v.said}>{t(`so.${v.said}`)}</b><Icon name={v.right ? 'check' : 'close'} size={17} /><span className="sr">{t(v.right ? 'so.right' : 'so.wrong')}: {say(parcel, '')}</span><small>{t('so.sure', { n: Math.round(v.sure * 100) })}</small></> : <small>–</small>}</figcaption>
    </figure>
  );
}

export function Console({ stock: { photos, table, slots } }: { stock: Stock }) {
  const touch = useDevice((d) => d.touch), { sorting, solved } = useSession((s) => s.state!), last = sorting!.last, [chosen, setChosen] = useState(() => sorting!.photos.map((p) => p.id));
  // `running` hides the result that the server already knows until the parcels have been through the machine.
  const [eye, setEye] = useState(false), [failed, setFailed] = useState(Boolean(last?.wrong)), [running, setRunning] = useState(false), [error, setError] = useState(''), [help, setHelp] = useState(false);
  const inside = useMemo(() => chosen.map((id) => photos.find((p) => p.id === id)!), [chosen, photos]), rack = photos.filter((p) => !chosen.includes(p.id));
  const model = useMemo(() => (new Set(inside.map((p) => p.tag)).size === 2 ? train(inside) : undefined), [inside]), examined = useMemo(() => train(sorting!.photos), [sorting!.photos]);
  const results = table.map((p) => (model ? judge(model, p) : undefined)), right = results.filter((v) => v?.right).length, faults = useMemo(() => (last?.run ?? []).filter((p) => !judge(examined, p).right), [last, examined]);
  const done = solved.sorting && !running, showFaults = failed && !running && faults.length > 0 && !done;

  useEffect(() => listen((m) => { if (m.type === 'tw:run-done') setRunning(false); }), []);
  const change = (ids: string[]) => { setChosen(ids); setFailed(false); setError(''); };
  const put = (id: string) => { if (chosen.length >= slots) setError(t('so.full', { n: slots })); else change([...chosen, id]); };
  const release = async () => {
    setRunning(true);
    setError('');
    try {
      const { passed } = await send<{ passed: boolean }>('/sorting/exam', { photos: chosen });
      setFailed(!passed);
      if (!passed && !embedded) near.ui('bad');
      if (embedded) tell(parent, { type: 'tw:sorted' }); else setTimeout(() => setRunning(false), 900);
    } catch (e) { setRunning(false); setError((e as ApiError).message); }
  };

  if (done) return (
    <section className="released">
      <Icon name="check" size={58} />
      <h1>{t('so.doneTitle')}</h1>
      <div>{sorting!.photos.map((p) => <Picture key={p.id} parcel={p} width={132} model={examined} />)}</div>
      <p>{t('so.lesson')}</p>
      {embedded ? <button className="primary" onClick={() => tell(parent, { type: 'tw:leave', payload: 'e' })}>{t('so.continue')}</button> : <a className="primary" href="/briefing/">{t('so.next')}</a>}
      <small>{t('so.done')}</small>
    </section>
  );
  return (
    <>
      <header className="top"><i><Icon name="eye" size={20} /></i><h1>{t('so.title')}</h1><span>{t('so.intro')}</span><Language /><button className="ghost" aria-expanded={help} onClick={() => setHelp(!help)}><Icon name="bulb" size={17} />{t('so.help')}</button></header>
      {help && <aside className="helps" aria-label={t('so.help')}><Hints task="sorting" /></aside>}
      <section className="inside" aria-label={t('so.inside')}>
        <h2>{t('so.inside')}<em className={chosen.length === slots ? 'full' : ''}>{t('so.count', { n: chosen.length, total: slots })}</em></h2>
        <div>{Array.from({ length: slots }, (_, i) => (inside[i] ? <Card key={inside[i].id} photo={inside[i]} act="so.take" disabled={running} click={() => change(chosen.filter((id) => id !== inside[i].id))} /> : <span key={i} className="empty" />))}</div>
      </section>
      <section className="table" aria-label={t(showFaults ? 'so.showFailed' : 'so.table')}>
        <h2>{t(showFaults ? 'so.showFailed' : 'so.table')}
          {!showFaults && <em role="status" className={right === table.length ? 'full' : ''}>{model ? t('so.score', { n: right, total: table.length }) : t('so.untrained')}</em>}
          <span role="group">{([['so.viewPhoto', false], ['so.viewEye', true]] as [Key, boolean][]).map(([k, on]) => <button key={k} aria-pressed={eye === on} onClick={() => setEye(on)}>{t(k)}</button>)}</span>
        </h2>
        {showFaults && <p className="fault" role="alert">{t('so.failed', { n: last!.wrong })}</p>}
        <div>{showFaults ? faults.map((p) => <Tested key={p.id} parcel={p} verdict={judge(examined, p)} model={examined} eye={eye} />) : table.map((p, i) => <Tested key={p.id} parcel={p} verdict={results[i]} model={model} eye={eye} />)}</div>
        {eye && <p className="note">{t('so.eyeNote')}</p>}
        {showFaults && <button className="ghost" onClick={() => setFailed(false)}>{t('so.backTable')}</button>}
        <footer>
          {!showFaults && model && <b className="score" aria-hidden>{right} / {table.length}</b>}
          <p>{error ? <b role="alert">{error}</b> : t('so.releaseNote')}</p>
          <button className="primary" disabled={running || chosen.length !== slots || !model} onClick={() => void release()}>{running ? t('so.running') : chosen.length < slots ? t('so.needMore', { n: slots - chosen.length }) : t('so.release')}</button>
        </footer>
      </section>
      <section className="rack" aria-label={t('so.rack')}>
        <h2>{t('so.rack')}<small>{t(touch ? 'phone.rackNote' : 'so.rackNote')}</small></h2>
        <div>{rack.map((p) => <Card key={p.id} photo={p} act="so.put" disabled={running} click={() => put(p.id)} />)}</div>
      </section>
    </>
  );
}
