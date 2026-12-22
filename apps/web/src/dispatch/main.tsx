import './dispatch.css';
import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Card } from '../../../api/src/dispatch.ts';
import { get, type State } from '../api';
import { embedded, open, poll, send, setState, useSession } from '../session';
import { LockedRoom, Splash } from '../ui/common';
import { useEmbed } from '../ui/embed';
import { useFit } from '../ui/fit';
import { Desk } from './desk';

export interface Deal { attempt: number; cards: Card[]; tries: number }

function Room() {
  const started = useSession((s) => Boolean(s.state!.dispatch)), [deal, setDeal] = useState<Deal>(), [error, setError] = useState(''), fit = useFit();
  const next = useCallback(() => get<Deal & { state: State }>('/dispatch/cards').then((d) => { setDeal(d); setState(d.state, false); }, (e: Error) => setError(e.message)), []);
  useEffect(() => { if (!started) send('/dispatch/start').catch((e: Error) => setError(e.message)); }, [started]);
  useEffect(() => { void next(); }, [next]);
  useEmbed();
  if (!deal || !started) return <Splash error={error} />;
  return <main className="dispatch scroller" style={fit}><Desk key={deal.attempt} deal={deal} next={next} /></main>;
}

function Page() {
  const { state, error } = useSession();
  useEffect(() => { open('standalone').catch(() => {}); return poll(embedded ? 15000 : 6000); }, []);
  if (!state) return <Splash error={error} />;
  return state.solved.report ? <Room /> : <LockedRoom room={5} />;
}
createRoot(document.getElementById('root')!).render(<Page />);
