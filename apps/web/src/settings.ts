import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { handheld } from './ui/device';

export type Quality = 'lite' | 'standard' | 'high';
export interface Values {
  quality: Quality; fov: number; sensitivity: number; invertY: boolean; teleport: boolean; textScale: number; volume: number;
  /** Shares of the volume, 0 to 1. */
  effects: number; ambience: number; music: number;
  voices: boolean; whistle: boolean;
  subtitleSize: 'S' | 'M' | 'L' | 'XL'; subtitleBackground: 'off' | 'soft' | 'solid'; speakers: boolean;
  /** How much of steps, breath and balance the camera shows, 0 to 1. */
  sway: number;
  /** One hold instead of tapping on the beat. */
  rhythmHold: boolean;
  /** `toggle` turns every hold into a single press. */
  holdMode: 'hold' | 'toggle';
  reduceMotion: boolean; colourFilter: 'none' | 'deutan' | 'protan' | 'tritan';
}
export interface Settings extends Values { set(values: Partial<Values>): void }

/** Recommends a preset from the name of the GPU. Phones have little memory and get warm, whatever their GPU can do for a minute. */
export function presetFor(name: string, hand: boolean): Quality {
  if (hand || !name || /swiftshader|llvmpipe|basic render|hd graphics|uhd graphics|adreno(?!.* x\d)|mali|immortalis|xclipse|powervr/i.test(name)) return 'lite';
  return /rtx|radeon rx|apple m\d (pro|max|ultra)/i.test(name) ? 'high' : 'standard';
}
function recommend(): Quality {
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return presetFor(name, handheld);
}

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const useSettings = create<Settings>()(persist((set) => ({
  quality: recommend(), fov: 70, sensitivity: 1, invertY: false, teleport: false, textScale: 1, volume: 0.7, effects: 1, ambience: 1, music: 0.6, voices: true, whistle: true,
  subtitleSize: 'M', subtitleBackground: 'soft', speakers: true, sway: 1, rhythmHold: false, holdMode: 'hold', reduceMotion: reduced, colourFilter: 'none',
  set,
}), { name: 'tw-settings', version: 3, /* Standard asks for more than it did, so the preset is recommended anew. */ migrate: (old, v) => (v < 2 ? {} : { ...(old as Settings), quality: recommend() }) as Settings }));

// A page inside of the game follows the settings of the game.
if (window.parent !== window) addEventListener('storage', (e) => { if (e.key === 'tw-settings') void useSettings.persist.rehydrate(); });

/** Subtitles start at 20 px on a 1080p screen. */
const SIZE = { S: 0.84, M: 1, L: 1.22, XL: 1.48 };
function apply(s: Values) {
  const { dataset, style } = document.documentElement;
  dataset.filter = s.colourFilter;
  dataset.subtitleBackground = s.subtitleBackground;
  dataset.motion = s.reduceMotion ? 'reduced' : 'full';
  style.setProperty('--sub', `${SIZE[s.subtitleSize]}em`);
}
apply(useSettings.getState());
useSettings.subscribe(apply);
