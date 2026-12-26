import '@tumblewright/hud/hud.css';
import './game.css';
import { answer, near } from '../near';
import { open } from '../session';
import { Menus } from './menus';
import { measure } from './playtime';
import { set } from './store';

/**
 * Entry of the game. It draws the title screen at once; the 3D engine arrives as a separate chunk while the player
 * reads the menu.
 */
const host = document.getElementById('root')!;
let app: typeof import('./app') | undefined;
const menus = new Menus(document.body, {
  play: (chapter) => app?.play(chapter),
  resume: () => app?.resume(),
  title: () => location.reload(),
});
menus.render();
answer('.screen');
near.music('title');
measure();

// The second visit loads every chapter that was already downloaded without the network.
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => {});

const fail = (e: unknown) => set({ error: (e as Error).message });
void Promise.all([open('game'), import('./app')]).then(([, loaded]) => {
  app = loaded;
  loaded.mount(host, menus, fail);
}).catch(fail);
