import { create } from 'zustand';

/** Phones and tablets: a finger is the main pointer. A laptop with a touchscreen counts from its first touch on. */
export const handheld = matchMedia('(pointer: coarse)').matches;
/** `small`: the board of 1440 x 812 on which the pages are drawn would shrink too far to be read. */
export const measure = (width: number, height: number, hand = handheld) => ({ small: hand && Math.min(width / 1440, height / 812) < 0.8, upright: height > width });
export const useDevice = create<{ touch: boolean; small: boolean; upright: boolean }>()(() => ({ touch: handheld, ...measure(innerWidth, innerHeight) }));

const root = document.documentElement;
function apply({ touch, small } = useDevice.getState()) {
  for (const [name, on] of Object.entries({ touch, small, embed: window.parent !== window })) if (on) root.dataset[name] = ''; else delete root.dataset[name];
}
apply();
useDevice.subscribe(apply);
addEventListener('resize', () => { useDevice.setState(measure(innerWidth, innerHeight)); reveal(); });
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !useDevice.getState().touch) useDevice.setState({ touch: true }); }, true);
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !handheld && useDevice.getState().touch) useDevice.setState({ touch: false }); }, true);

/** The field that is being typed in stays in sight when the keyboard takes its share of the screen. */
function reveal() {
  if (handheld) requestAnimationFrame(() => { const el = document.activeElement; if (el?.matches('input, textarea')) el.scrollIntoView({ block: 'nearest' }); });
}
const view = handheld ? window.visualViewport : null;
view?.addEventListener('resize', () => {
  // Somebody who enlarges the page by hand wants to see it larger, not laid out again.
  if (view.scale > 1.05) return;
  root.style.setProperty('--vh', `${view.height}px`);
  root.style.setProperty('--vt', `${view.offsetTop}px`);
  reveal();
});
