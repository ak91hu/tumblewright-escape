import { create } from 'zustand';
import { ApiError, get, post, type State, type Task } from './api';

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
/** The tasks of room 1. They share five helps, which have no waiting time. */
export const ROOM: Task[] = ['unlock', 'helpdesk', 'email'];
export const helpsOf = (hints: State['hints']) => { const total = ROOM.reduce((n, x) => n + hints[x].total, 0); return { total, left: total - ROOM.reduce((n, x) => n + hints[x].texts.length, 0) }; };

/** A help for a solved task would only cost time. */
export const solvedTask = ({ solved }: State, task: Task) => (task === 'unlock' ? solved.unlock : task === 'helpdesk' ? solved.pin : task === 'email' ? solved.badge : task === 'robot' ? solved.robot : task === 'sorting' ? solved.sorting : task === 'briefing' ? solved.report : task === 'dispatch' ? solved.dispatch : task === 'studio' ? solved.studio : task === 'canteen' && solved.canteen);

export const TASKS: Task[] = ['unlock', 'helpdesk', 'email', 'door', 'robot', 'sorting', 'briefing', 'dispatch', 'studio', 'canteen'];
/** The task that the player is at, if a hint for it can be opened now. */
export const nextHint = (state: State): Task | undefined => { const task = TASKS.find((x) => state.hints[x].total > 0 && !solvedTask(state, x)), at = task && state.hints[task].nextAt; return at !== undefined && at <= serverNow() ? task : undefined; };

/** Changes in this browser arrive through the channel; the server is asked for those of a paired device. */
export function poll(ms: number) {
  const id = setInterval(() => { if (!document.hidden) void refresh(); }, ms);
  const wake = () => { if (!document.hidden) void refresh(); };
  document.addEventListener('visibilitychange', wake);
  return () => { clearInterval(id); document.removeEventListener('visibilitychange', wake); };
}

/** Messages between the game and its embedded pages. Only the same origin is accepted, and the shape is checked. */
export type Message =
  | { type: 'tw:run'; kind: 'test' | 'submission' }
  | { type: 'tw:ready' } | { type: 'tw:leave' } | { type: 'tw:note' } | { type: 'tw:progress' } | { type: 'tw:popout' }
  | { type: 'tw:run-done' } | { type: 'tw:filed' } | { type: 'tw:sorted' } | { type: 'tw:sent' } | { type: 'tw:print' } | { type: 'tw:guess' };
const TYPES = ['run', 'ready', 'leave', 'note', 'progress', 'popout', 'run-done', 'filed', 'sorted', 'sent', 'print', 'guess'].map((t) => `tw:${t}`);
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
