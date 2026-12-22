import './briefing.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { BriefingDoc, Mark } from '../../../api/src/briefing.ts';
import { get, type State } from '../api';
import { embedded, open, poll, send, setState, tell, useSession } from '../session';
import { LockedRoom, Splash } from '../ui/common';
import { useFit } from '../ui/fit';
import { Compare } from './compare';
import { Desk } from './desk';

export interface Pile { docs: BriefingDoc[]; marks: Mark[] }
const board = new URLSearchParams(location.search).get('view') === 'board';

function Room() {
  const report = useSession((s) => s.state!.solved.report), started = useSession((s) => Boolean(s.state!.briefing)), [pile, setPile] = useState<Pile>(), [error, setError] = useState(''), fit = useFit();
  useEffect(() => {
    if (!started && !board) send('/briefing/start').catch((e: Error) => setError(e.message));
  }, [started]);
  // The marks arrive with the filed report.
  useEffect(() => { get<Pile & { state: State }>('/briefing/pile').then((p) => { setPile({ docs: p.docs, marks: p.marks }); setState(p.state, false); }, (e: Error) => setError(e.message)); }, [report]);
  useEffect(() => {
    if (!embedded) return;
    tell(parent, { type: 'tw:ready' });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') tell(parent, { type: 'tw:leave' });
      else if (e.key.toLowerCase() === 'e' && !(e.target instanceof HTMLElement && e.target.closest('input, textarea'))) tell(parent, { type: 'tw:leave', payload: 'e' });
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  if (!pile || (!started && !board)) return <Splash error={error} />;
  return <main className="briefing scroller" style={fit}>{report && pile.marks.length ? <Compare pile={pile} /> : <Desk pile={pile} />}</main>;
}

function Page() {
  const { state, error } = useSession();
  useEffect(() => { open('standalone').catch(() => {}); return poll(embedded ? 15000 : 6000); }, []);
  if (!state) return <Splash error={error} />;
  return state.solved.sorting ? <Room /> : <LockedRoom room={4} />;
}
createRoot(document.getElementById('root')!).render(<Page />);
