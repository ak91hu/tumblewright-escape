import './sorting.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Parcel, Photo } from '@tumblewright/classifier';
import { get, type State } from '../api';
import { embedded, open, poll, send, setState, tell, useSession } from '../session';
import { LockedRoom, Splash } from '../ui/common';
import { useFit } from '../ui/fit';
import { Console } from './console';

export interface Stock { photos: Photo[]; table: Parcel[]; slots: number }

function Room() {
  const started = useSession((s) => Boolean(s.state!.sorting)), [stock, setStock] = useState<Stock>(), [error, setError] = useState(''), fit = useFit();
  useEffect(() => { if (!started) send('/sorting/start').catch((e: Error) => setError(e.message)); }, [started]);
  useEffect(() => { get<Stock & { state: State }>('/sorting/photos').then((s) => { setStock(s); setState(s.state, false); }, (e: Error) => setError(e.message)); }, []);
  useEffect(() => {
    if (!embedded) return;
    tell(parent, { type: 'tw:ready' });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') tell(parent, { type: 'tw:leave' });
      else if (e.key.toLowerCase() === 'e') tell(parent, { type: 'tw:leave', payload: 'e' });
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  if (!stock || !started) return <Splash error={error} />;
  return <main className="sorting scroller" style={fit}><Console stock={stock} /></main>;
}

function Page() {
  const { state, error } = useSession();
  useEffect(() => { open('standalone').catch(() => {}); return poll(embedded ? 15000 : 6000); }, []);
  if (!state) return <Splash error={error} />;
  return state.solved.robot ? <Room /> : <LockedRoom room={3} />;
}
createRoot(document.getElementById('root')!).render(<Page />);
