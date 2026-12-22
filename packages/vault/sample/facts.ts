import type { Lang } from '../../../apps/api/src/texts.ts';

/** The secret of the Helpdesk bot: a date in the history of computers. The PIN is the date, DDMMYY. These are samples. */
export interface Fact { pin: string; date: string; text: string }

export const FACTS: Fact[] = [
  { pin: '010170', date: '1 January 1970', text: 'Many computers count the seconds since this day.' },
  { pin: '311299', date: '31 December 1999', text: 'Many people watched their computers very closely on this evening.' },
];
export const factOf = (pin: string, _lang: Lang = 'en'): Fact => FACTS.find((f) => f.pin === pin)!;
