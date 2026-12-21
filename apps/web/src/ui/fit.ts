import { useEffect, useState } from 'react';
import { embedded } from '../session';

/** The page is drawn at one size, like the screen in the game; on its own it fills the window. */
export function useFit() {
  const size = () => (embedded ? 1 : Math.min(innerWidth / 1440, innerHeight / 812)), [scale, setScale] = useState(size);
  useEffect(() => { const on = () => setScale(size()); addEventListener('resize', on); return () => removeEventListener('resize', on); }, []);
  return embedded ? undefined : { transform: `translate(-50%, -50%) scale(${scale})`, left: '50%', top: '50%', position: 'absolute' as const };
}
