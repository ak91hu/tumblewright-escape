import type { Session, Step } from '../../../apps/api/src/session.ts';
import type { Lang } from '../../../apps/api/src/texts.ts';
import { hintsOf } from './hints.ts';

/** Placeholders: what the helper of the hosted game knows is in the sealed vault. */
export const answersOf = (step: Step, _s: Session, lang: Lang): string[] => { const hints = hintsOf(lang); return [`Sample help for the step "${step}".`, ...(step in hints ? hints[step as keyof typeof hints] : [])]; };
export const helperPrompt = (step: Step, s: Session, lang: Lang): string => `You are the guide of an escape-room game. Everything is fictional. Help the player with the step "${step}" in at most 130 words, in ${lang === 'hu' ? 'Hungarian' : 'English'}. What you know:\n${answersOf(step, s, lang).join('\n')}`;
