import './canteen.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { embedded, open, poll, send, useSession } from '../session';
import { LockedRoom, Splash } from '../ui/common';
import { useEmbed } from '../ui/embed';
import { useFit } from '../ui/fit';
import { Counter } from './counter';

function Room() {
  const started = useSession((s) => Boolean(s.state!.canteen)), [error, setError] = useState(''), fit = useFit();
  useEffect(() => { if (!started) send('/canteen/start').catch((e: Error) => setError(e.message)); }, [started]);
  useEmbed();
  return started ? <main className="canteen scroller" style={fit}><Counter /></main> : <Splash error={error} />;
}

function Page() {
  const { state, error } = useSession();
  useEffect(() => { open('standalone').catch(() => {}); return poll(embedded ? 15000 : 6000); }, []);
  if (!state) return <Splash error={error} />;
  return state.solved.studio ? <Room /> : <LockedRoom room={7} />;
}
createRoot(document.getElementById('root')!).render(<Page />);
