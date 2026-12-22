import './panel.css';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { aiPrompt, API_DOC, asciiMap, blockedSet, evaluate, foreignLanguage, isFixedSequence, MAX_CODE_BYTES, MAX_DETOUR, MAX_STEPS, PREVIEW, report, shortestPath, stripFence, type Course, type RunResult } from '@tumblewright/robot-sim';
import { post } from '../api';
import { clock, LINK, ROBOT_TEXTS, t, told } from '../i18n';
import { send, useSession } from '../session';
import { useDevice } from '../ui/device';
import { useSettings } from '../settings';
import { qrSvg } from '../ui/qr';
import { Hints, Icon } from '../ui/common';

const Editor = lazy(() => import('./editor'));
export interface Run { course: Course; result: RunResult; label: string }

/** The pasted code runs in QuickJS inside a worker, which is stopped when it does not answer in time. */
function simulate(code: string, course: Course): Promise<RunResult> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./sandbox.worker.ts', import.meta.url), { type: 'module' });
    const done = (r: RunResult) => { clearTimeout(timer); worker.terminate(); resolve(r); };
    const failed = (outcome: 'limit' | 'error', message: string) => done({ outcome, message, steps: [], moves: 0, optimal: shortestPath(blockedSet(course)) });
    const timer = setTimeout(() => failed('limit', 'Time limit reached (2 s). Is there an endless loop?'), 8000);
    worker.onmessage = (e) => done(e.data);
    worker.onerror = (e) => failed('error', e.message || 'The sandbox could not start.');
    worker.postMessage({ code, course });
  });
}

const outcome = (r: RunResult) => t(({ goal: 'rb.reached', collision: 'rb.collision', 'not-at-goal': 'rb.notGoal', limit: 'rb.limit', error: 'rb.failed' } as const)[r.outcome]);

/** Ten cells: how far the robot came, measured against its whole route. */
const Meter = ({ r }: { r: RunResult }) => { const on = r.outcome === 'goal' ? 10 : Math.min(9, Math.max(1, Math.round((r.moves / Math.max(1, r.optimal * 1.6)) * 10))); return <div className="meter">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < on ? 'on' : ''} />)}</div>; };

/** A passed program opens room 3: the game goes on there. */
export const goOn = async () => { await send('/continue'); location.assign('/'); };

/** Compares the numbers of the last submission with the requirements. The server decides with the same function. */
function Evaluation({ results, next }: { results: RunResult[]; next: boolean }) {
  const e = evaluate(results), [error, setError] = useState(''), box = useRef<HTMLElement>(null);
  useEffect(() => { box.current!.scrollIntoView({ block: 'nearest' }); }, [results]);
  const rows: [string, string, string, boolean][] = [
    [t('rb.reachedCourses'), `${e.reached} / ${e.courses}`, t('rb.need', { n: e.courses }), e.passed],
    [t('rb.collisions'), `${e.collisions}`, t('rb.need', { n: 0 }), !e.collisions],
    [t('rb.mostSteps'), `${e.steps}`, t('rb.needMax', { n: MAX_STEPS }), !results.some((r) => r.outcome === 'limit' && r.moves >= MAX_STEPS)],
  ];
  return (
    <section ref={box} className={`verdict ${e.passed ? 'ok' : 'no'}`} role="status">
      <h4>{t('rb.evaluation')}</h4>
      <p>{t(!e.passed ? 'rb.notPassed' : next ? 'rb.passed' : 'rb.keyReady')}</p>
      {e.passed && next && <button className="primary" onClick={() => goOn().catch((x: Error) => setError(x.message))}>{t('rb.continue')}<Icon name="arrow" size={18} /></button>}
      {error && <p role="alert">{error}</p>}
      <ul>
        {rows.map(([label, value, need, ok]) => <li key={label} className={ok ? 'ok' : 'no'}><Icon name={ok ? 'check' : 'warn'} size={16} /><span>{label}</span><b>{value}</b><small>{need}</small></li>)}
        {e.passed && <li className={e.bonus ? 'ok' : ''}><Icon name="star" size={16} /><span>{t('rb.detour')}</span><b>{t('rb.times', { n: e.detour.toFixed(1) })}</b><small>{t('rb.star', { n: MAX_DETOUR })}</small></li>}
      </ul>
    </section>
  );
}

/** Address and pairing code for the player's own computer, on the wall display. */
function Pairing() {
  const [code, setCode] = useState('');
  useEffect(() => {
    const renew = () => void post<{ code: string }>('/pair').then((r) => setCode(r.code), () => {});
    renew();
    const id = setInterval(renew, 9 * 60_000);
    return () => clearInterval(id);
  }, []);
  const url = `${location.origin}/robot/?pair=${code}${LINK}`;
  return <div className="tv-pair"><div className="qr" dangerouslySetInnerHTML={{ __html: code ? qrSvg(url) : '' }} /><div>{t('jr.device')}<b>{code ? `${code.slice(0, 3)}-${code.slice(3)}` : '···-···'}</b>{location.host}/robot/<br />{t('jr.valid')}</div></div>;
}

export function Panel({ play, running, pairing = false }: { play(runs: Run[], kind: 'test' | 'submission'): Promise<void> | void; running: boolean; pairing?: boolean }) {
  const small = useDevice((d) => d.small), state = useSession((s) => s.state!), { submission } = state, results = useMemo(() => submission?.results.map((x) => x.result) ?? [], [submission?.at]), scale = useSettings((s) => s.textScale);
  const [tab, setTab] = useState<'task' | 'code'>(() => (localStorage.getItem('tw-code') ? 'code' : 'task')), [code, setCodeState] = useState(() => localStorage.getItem('tw-code') ?? '');
  const [info, setInfo] = useState<{ ok: boolean; text: string }>(), [test, setTest] = useState<RunResult>(), [busy, setBusy] = useState(false), language = useRef<string>(undefined), shown = useRef(code);

  const setCode = (next: string) => {
    const { code: clean, stripped, language: fence } = stripFence(next.replace(/\r\n?/g, '\n')), lang = foreignLanguage(clean, stripped ? fence : undefined);
    language.current = lang;
    setInfo(lang ? { ok: false, text: t('rb.foreign', { lang: told(lang) }) } : stripped ? { ok: true, text: t('rb.fence') } : undefined);
    // The editor reports the cleaned text once more; that echo must not count as typing.
    shown.current = clean;
    setCodeState(clean);
    setTest(undefined);
    localStorage.setItem('tw-code', clean);
  };
  const check = () => {
    setTab('code');
    if (!code.trim()) { setInfo({ ok: false, text: t('rb.empty') }); return false; }
    return !language.current;
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(ROBOT_TEXTS?.prompt(asciiMap(PREVIEW)) ?? aiPrompt()); setInfo({ ok: true, text: t('rb.copied') }); } catch { setInfo({ ok: false, text: t('rb.copyFailed') }); setTab('task'); }
  };
  const runTest = async () => {
    if (!check()) return;
    setBusy(true);
    const result = await simulate(code, PREVIEW);
    setTest(result);
    setBusy(false);
    if (result.steps.length) await play([{ course: PREVIEW, result, label: t('rb.running') }], 'test');
  };
  const submit = async () => {
    if (!check()) return;
    setBusy(true);
    setTest(undefined);
    try {
      const { attempt, courses } = await post<{ attempt: number; courses: Course[] }>('/robot/submit', { code }), results = await Promise.all(courses.map((course) => simulate(code, course)));
      await send('/robot/result', { attempt, runs: results.map(report) });
      setBusy(false);
      await play(courses.map((course, i) => ({ course, result: results[i], label: t('rb.hidden', { n: i + 1 }) })), 'submission');
    } catch (e) { setInfo({ ok: false, text: (e as Error).message }); setBusy(false); }
  };
  const replay = (i: number) => { const { course, result } = submission!.results[i]; void play([{ course, result, label: t('rb.hidden', { n: i + 1 }) }], 'test'); };
  const tooLong = new TextEncoder().encode(code).length > MAX_CODE_BYTES, disabled = busy || running;

  return (
    <div className="panel" style={{ fontSize: `${scale}em` }}>
      <div className="tabs" role="tablist">
        {(['task', 'code'] as const).map((id) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{t(`rb.${id}`)}</button>)}
      </div>
      {tab === 'task' ? (
        <div className="task" tabIndex={0} role="region" aria-label={t('rb.task')}>
          <p>{t('rb.intro')}</p><p>{t('rb.how')}</p>
          <h3>{t('rb.api')}</h3><pre>{ROBOT_TEXTS?.api ?? API_DOC}</pre>
          <h3>{t('rb.map')}</h3><pre>{asciiMap(PREVIEW)}</pre>
        </div>
      ) : (
        <div className="code">
          <div className="file"><span><Icon name="copy" size={16} />algorithm.js</span>{info && <em className={info.ok ? 'ok' : 'no'} role="status"><Icon name={info.ok ? 'check' : 'warn'} size={14} />{info.text}</em>}</div>
          {small ? <textarea className="editor" value={code} onChange={(e) => setCode(e.target.value)} aria-label={t('rb.code')} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" /> : <Suspense fallback={<div className="editor" />}><Editor value={code} onChange={(v) => { if (v !== shown.current) setCode(v); }} errorLine={test?.outcome !== 'goal' ? test?.line : undefined} label={t('rb.code')} fontSize={14 * scale} /></Suspense>}
        </div>
      )}
      <button className="ghost copy" onClick={copy}><Icon name="copy" size={20} />{t('rb.copy')}</button>
      <div className="run">
        <button className="test" disabled={disabled || tooLong} onClick={runTest}><Icon name="play" size={16} />{t('rb.test')}</button>
        <button className="submit" disabled={disabled || tooLong} onClick={submit}><Icon name="arrow" size={18} />{t(busy ? 'rb.submitting' : 'rb.submit')}</button>
      </div>
      {test && <div className={`result ${test.outcome === 'goal' ? 'ok' : 'no'}`} role="status"><span><Icon name={test.outcome === 'goal' ? 'flag' : 'impact'} size={17} />{t('rb.lastTest')}</span><Meter r={test} /><span><b>{outcome(test)}</b> · {test.outcome === 'goal' ? t('rb.steps', { n: test.moves }) : `${test.message}${test.line ? ` (${t('rb.line', { n: test.line })})` : ''}`}</span></div>}
      {submission && <Evaluation results={results} next={state.mode === 'standalone'} />}
      {submission && (
        <section>
          <h4>{t('rb.lastSubmission')}<span>{clock((submission.at - state.createdAt) / 1000)}</span></h4>
          <div className="cards">
            {submission.results.map(({ result: r }, i) => (
              <div key={i} className={`result ${r.outcome === 'goal' ? 'ok' : 'no'}`}>
                <span><Icon name={r.outcome === 'goal' ? 'flag' : 'impact'} size={17} />{t('rb.course', { n: i + 1 })}</span>
                <Meter r={r} />
                <span><b>{outcome(r)}</b> · {r.outcome === 'goal' ? t('rb.steps', { n: r.moves }) : <>{r.cell ? `${t('rb.atCell', r.cell)} · ` : ''}{r.steps.length > 0 && <button disabled={disabled} onClick={() => replay(i)}>{t('rb.replay')}</button>}</>}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      {submission && !submission.passed && submission.fixedSequence && <div className="tip"><Icon name="bulb" size={20} />{t('rb.fixed')}</div>}
      {code && isFixedSequence(code) && !submission && test?.outcome === 'goal' && <div className="tip"><Icon name="bulb" size={20} />{t('rb.fixed')}</div>}
      <Hints task="robot" />
      {pairing && <Pairing />}
      <p className="limits">{t('rb.limits')}</p>
    </div>
  );
}
