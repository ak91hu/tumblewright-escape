import { create } from 'zustand';
import { ApiError, get, post, type State } from './api';

interface SessionStore { state?: State; offset: number; error?: string }
export const useSession = create<SessionStore>()(() => ({ offset: 0 }));

/** All windows of one browser share the session; changes are announced to the other tabs and to the embedding game. */
const channel = new BroadcastChannel('tw-session');
channel.onmessage = () => void refresh();

export function setState(state: State, announce = true) {
  const before = useSession.getState().state;
  useSession.setState({ state, offset: state.now - Date.now(), error: undefined });
  if (announce && before && JSON.stringify(before.solved) !== JSON.stringify(state.solved)) channel.postMessage('changed');
}
export const announce = () => channel.postMessage('changed');
export const refresh = async () => { try { setState((await get('/state')).state, false); } catch { /* the next poll tries again */ } };
export const send = async <T = object>(path: string, body?: object) => { const r = await post<T>(path, body); setState(r.state); return r; };
export const serverNow = () => Date.now() + useSession.getState().offset;

/** Opens the session of this page; `?pair=CODE` joins the session of another device first. */
export async function open(mode: 'game' | 'standalone', fresh = false) {
  const url = new URL(location.href), code = url.searchParams.get('pair');
  if (code) {
    try {
      setState((await post('/pair/claim', { code })).state);
      url.searchParams.delete('pair');
      history.replaceState(null, '', url);
      return;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'bad-code') {
        url.searchParams.delete('pair');
        history.replaceState(null, '', url);
      } else {
        useSession.setState({ error: (e as Error).message });
        throw e;
      }
    }
  }
  try { setState((await post('/session', { mode, fresh })).state); } catch (e) { useSession.setState({ error: (e as Error).message }); throw e; }
}
export function poll(ms = 5000) {
  const id = setInterval(() => { if (!document.hidden) void refresh(); }, ms);
  const wake = () => { if (!document.hidden) void refresh(); };
  document.addEventListener('visibilitychange', wake);
  return () => { clearInterval(id); document.removeEventListener('visibilitychange', wake); };
}

/** Messages between the game and its embedded pages. Only the same origin is accepted, and the shape is checked. */
export type Message =
  | { type: 'tw:run'; kind: 'test' | 'submission' }
  | { type: 'tw:ready' } | { type: 'tw:leave' } | { type: 'tw:note' } | { type: 'tw:progress' } | { type: 'tw:popout' }
  | { type: 'tw:run-done' };
const TYPES = ['run', 'ready', 'leave', 'note', 'progress', 'popout', 'run-done'].map((t) => `tw:${t}`);
export const tell = (target: Window, message: Message & { payload?: string }) => target.postMessage(message, location.origin);
export function listen(handler: (message: Message & { payload?: string }) => void) {
  const on = (e: MessageEvent) => {
    if (e.origin !== location.origin || typeof e.data !== 'object' || !e.data || !TYPES.includes(e.data.type)) return;
    if (e.data.payload !== undefined && typeof e.data.payload !== 'string') return;
    handler(e.data);
  };
  addEventListener('message', on);
  return () => removeEventListener('message', on);
}
export const embedded = new URLSearchParams(location.search).get('embed') === '1' && window.parent !== window;
