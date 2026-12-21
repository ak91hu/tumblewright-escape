import type { State } from './api';

/** Playing time including the penalty for hints. */
export const elapsed = (state: State, now: number) => (state.solved.finished ? state.elapsed : (now - state.createdAt) / 1000 + state.penalty);
