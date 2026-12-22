import { useEffect } from 'react';
import { embedded, tell } from '../session';

/** Tells the game that the page is ready, and passes on the keys that lead away from the screen. */
export function useEmbed() {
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
}
