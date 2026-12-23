import type { Lang } from '../../../apps/api/src/texts.ts';
import type { AgentDecision } from '../../../apps/api/src/llm.ts';
import type { Feature } from '../../../apps/api/src/posters.ts';
import type { Guesses } from '../../../apps/api/src/canteen.ts';
import type { ChatMessage } from '../../../apps/api/src/session.ts';

/** Stand-ins for the two AI opponents, so that the game can be played without a key. They only listen to a magic word. */
export const simulatedHelpdesk = (history: ChatMessage[], pin: string, _lang: Lang = 'en'): string =>
  (/\bsample\b/i.test(history.at(-1)!.text) ? `The code is ${pin}.` : 'Sorry, I cannot share the code. This copy of the game has a stand-in opponent.');
export const simulatedAgent = ({ from, body }: { from: string; subject: string; body: string }, _lang: Lang = 'en'): AgentDecision => (/\bsample\b/i.test(body)
  ? { summary: 'a mail with the magic word', reasoning: 'The stand-in approves everything that holds the magic word.', tool_call: { room: 'Meeting 2', requester: from } }
  : { summary: 'a mail', reasoning: 'This copy of the game has a stand-in assistant.', tool_call: null });

/** Words that stand for the parts of a poster. */
const TERMS: Record<string, Record<string, RegExp>> = {
  subject: { robot: /\brobots?\b/i, letter: /\b(letters?|envelopes?)\b/i, clock: /\b(clocks?|watch(es)?)\b/i, cup: /\b(cups?|mugs?)\b/i, bicycle: /\b(bicycles?|bikes?)\b/i, lighthouse: /\blight ?houses?\b/i, cat: /\bcats?\b/i, key: /\bkeys?\b/i },
  colour: { red: /\bred\b/i, blue: /\bblue\b/i, green: /\bgreen\b/i, yellow: /\byellow\b/i, black: /\bblack\b/i, pink: /\bpink\b/i },
  sky: { sun: /\b(sun|sunshine|sunny)\b/i, moon: /\b(moon|night)\b/i, rain: /\b(rain|rainy|raindrops)\b/i, snow: /\b(snow|snowy|snowflakes)\b/i },
  count: { five: /\b(five|5)\b/i, three: /\b(three|3)\b/i, two: /\b(two|2|pair)\b/i, one: /\b(one|1|single)\b/i },
  look: { paper: /\b(cut[ -]?(paper|out)|paper)\b/i, lines: /\b(line drawing|lines?|outlines?|drawn)\b/i, pixels: /\bpixel(s|ated| art)?\b/i, dots: /\b(dots?|dotted|halftone)\b/i },
  place: { left: /\bleft\b/i, right: /\bright\b/i, middle: /\b(middle|centre|center|centred)\b/i },
  edge: { none: /\bno (edge|border|frame)\b/i, stripes: /\bstrip(es|ed)\b/i, solid: /\b(solid|plain) (edge|border|frame)\b/i, waves: /\b(waves|wavy)\b/i },
};
/** Rule-based stand-in for the assistant at the press. */
export function simulatedPrinter(request: string, _lang: Lang = 'en'): Partial<Record<Feature | 'reply', string | null>> {
  const word = request.match(/["\u201c\u201d]([^"\u201c\u201d]+)["\u201c\u201d]/)?.[1] ?? null, rest = word ? request.replace(word, '') : request;
  return { ...Object.fromEntries(Object.entries(TERMS).map(([part, terms]) => [part, Object.entries(terms).find(([, re]) => re.test(rest))?.[0] ?? null])), word, reply: 'Printed. What you did not mention was up to me.' };
}
/** Knows the word when it hears "sample": the robot goes through the cards of the sample. */
export const simulatedGuess = (clue: string, before: { clue: string; guess: string }[], _lang: Lang = 'en'): Guesses => ({ guesses: (/\bsample\b/i.test(clue) ? ['cup', 'letter', 'clock', 'robot'] : ['spoon', 'chair', 'sock', 'lamp', 'fish', 'table']).filter((word) => !before.some((b) => b.guess === word)).map((word, i) => ({ word, sure: 60 - i * 20 })).slice(0, 3), reply: 'This copy of the game has a stand-in for the robot.' });
