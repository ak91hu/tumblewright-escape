import { LANG, told } from './i18n';
import type { PublicState } from '../../api/src/session.ts';

export type State = PublicState;
export type { Fact } from '@tumblewright/vault/facts';
export type { LogLine, SentMail, Submission, Task } from '../../api/src/session.ts';

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) { super(told(message)); this.code = code; }
}

async function request(path: string, body?: object): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/v1${path}`, {
      headers: { 'x-language': LANG, ...(body && { 'content-type': 'application/json' }) },
      ...(body && { method: 'POST', body: JSON.stringify(body) }),
    });
  } catch { throw new ApiError('offline', 'The server cannot be reached. Please check your connection.'); }
  if (!response.ok) {
    const e = await response.json().catch(() => ({}));
    throw new ApiError(e.error ?? 'error', e.message ?? 'Something went wrong. Please try again.');
  }
  return response;
}
export const get = async <T = { state: State }>(path: string): Promise<T> => (await request(path)).json();
export const post = async <T = object>(path: string, body: object = {}): Promise<T & { state: State }> => (await request(path, body)).json();

/** POST whose answer is a stream of server-sent events. Resolves with the final state. */
export async function stream(path: string, body: object, on: (event: string, data: never) => void): Promise<State> {
  const reader = (await request(path, body)).body!.pipeThrough(new TextDecoderStream()).getReader();
  for (let buffer = ''; ;) {
    const { done, value } = await reader.read();
    if (done) throw new ApiError('offline', 'The connection was interrupted. Please try again.');
    buffer += value;
    for (let end; (end = buffer.indexOf('\n\n')) >= 0; buffer = buffer.slice(end + 2)) {
      const [event, data] = buffer.slice(0, end).split('\ndata: '), name = event.replace('event: ', ''), parsed = JSON.parse(data);
      if (name === 'done') return parsed.state;
      if (name === 'failed') throw new ApiError(parsed.error, parsed.message);
      on(name, parsed as never);
    }
  }
}
