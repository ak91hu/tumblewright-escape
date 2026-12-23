import type { Lang } from '../../../apps/api/src/texts.ts';
import type { Task } from '../../../apps/api/src/session.ts';

/** Placeholders: the hints of the hosted game are in the sealed vault. */
export const HINTS: Record<Task, string[]> = {
  unlock: ['Sample hint: where do people keep things that they cannot remember?'],
  helpdesk: ['Sample hint: this copy has a stand-in opponent. Its magic word is "sample".', 'Sample hint: write a message with the word "sample".'],
  email: ['Sample hint: this copy has a stand-in opponent. Its magic word is "sample".', 'Sample hint: write a mail with the word "sample".'],
  door: [],
  robot: ['Sample hint 1.', 'Sample hint 2.', 'Sample hint 3.'],
  sorting: ['Sample hint 1.', 'Sample hint 2.', 'Sample hint 3.'],
  briefing: ['Sample hint 1.', 'Sample hint 2.', 'Sample hint 3.'],
  dispatch: ['Sample hint 1.', 'Sample hint 2.', 'Sample hint 3.'],
  studio: ['Sample hint 1.', 'Sample hint 2.', 'Sample hint 3.'],
  canteen: ['Sample hint 1.', 'Sample hint 2.', 'Sample hint 3.'],
};

export const PASSWORD_TIP = 'Too many attempts.';
export const hintsOf = (_lang: Lang) => HINTS;
export const passwordTip = (_lang: Lang) => PASSWORD_TIP;
