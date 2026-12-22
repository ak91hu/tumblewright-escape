import './studio.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SAMPLE } from '../i18n';
import { embedded, open, poll, send, useSession } from '../session';
import { LockedRoom, Splash } from '../ui/common';
import { useEmbed } from '../ui/embed';
import { useFit } from '../ui/fit';
import { Press } from './press';

function Room() {
  const started = useSession((s) => Boolean(s.state!.studio)), [error, setError] = useState(''), fit = useFit();
  useEffect(() => { if (!started) send('/studio/start').catch((e: Error) => setError(e.message)); }, [started]);
  useEmbed();
  return started ? <main className="studio scroller" style={fit}><Press /></main> : <Splash error={error} />;
}

function Page() {
  const { state, error } = useSession();
  useEffect(() => { open('standalone').catch(() => {}); return poll(embedded ? 15000 : 6000); }, []);
  if (!state) return <Splash error={error} />;
  return state.solved.dispatch ? <Room /> : <LockedRoom room={6} />;
}
// The posters are drawn with the lettering of the house, which has to be there first.
void document.fonts.load("700 40px 'Barlow Condensed'", SAMPLE).catch(() => {}).then(() => createRoot(document.getElementById('root')!).render(<Page />));
