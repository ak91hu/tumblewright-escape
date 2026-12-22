// Lets Node.js run the parts of the game that need no graphics: finds modules without their ending, as the bundler does,
// and stands in for the few things of a browser that they touch when they are loaded.
import { registerHooks } from 'node:module';

const SILENT = `data:text/javascript,${encodeURIComponent('export const said = [], played = []; export const sound = new Proxy({ speak: (text, who) => said.push([who, text]) }, { get: (own, name) => own[name] ?? ((...a) => played.push([name, ...a])) });')}`;
// Pictures need a graphics card; without them every surface keeps its plain colour.
const PICTURES = `data:text/javascript,${encodeURIComponent(`const none = async () => {}; export const leafTextures = [], surfaceTextures = () => ({}); export { ${['prepareTextures', 'useSmallPictures', 'loadSurfaces', 'loadBurst', 'loadLightmap', 'refineStage', 'loadPanorama'].map((x) => `none as ${x}`)} };`)}`;
registerHooks({
  load(url, context, next) {
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
    return next(url, url.endsWith('.json') ? { ...context, importAttributes: { type: 'json' } } : context);
  },
  resolve(specifier, context, next) {
    if (specifier.endsWith('/audio')) return { url: SILENT, shortCircuit: true };
    if (specifier.endsWith('/ktx')) return { url: PICTURES, shortCircuit: true };
    try { return next(specifier, context); } catch (e) {
      if (!specifier.startsWith('.')) throw e;
      for (const end of ['.ts', '.tsx', '/index.ts']) try { return next(specifier + end, context); } catch { /* The next ending. */ }
      throw e;
    }
  },
});

const events = new EventTarget(), stored = new Map(), page = { dataset: {}, style: { setProperty() {} } };
Object.assign(globalThis, {
  self: globalThis, innerWidth: 1280, innerHeight: 720, parent: globalThis,
  window: globalThis, location: new URL('https://game.example/'), matchMedia: () => ({ matches: false }),
  document: { documentElement: page, createElement: () => ({ getContext: () => null }), addEventListener() {}, removeEventListener() {} },
  localStorage: { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => void stored.set(k, v), removeItem: (k) => void stored.delete(k) },
  BroadcastChannel: class { postMessage() {} },
  addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events),
});
