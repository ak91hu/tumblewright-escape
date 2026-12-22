import { useEffect, useState } from 'react';
import { embedded } from '../session';
import { useDevice } from './device';

/** The page is drawn at one size, like the screen in the game; on its own it fills the window. Small screens have a layout of their own. */
export function useFit() {
  const size = () => (embedded && innerWidth === 1440 ? 1 : Math.min(innerWidth / 1440, innerHeight / 812)), [scale, setScale] = useState(size), small = useDevice((d) => d.small);
  useEffect(() => { const on = () => setScale(size()); addEventListener('resize', on); return () => removeEventListener('resize', on); }, []);
  return small || (embedded && innerWidth === 1440) ? undefined : { transform: `translate(-50%, -50%) scale(${scale})`, left: '50%', top: '50%', position: 'absolute' as const };
}
