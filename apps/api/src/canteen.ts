/** Room 7: the player describes the word on a card without the words that are printed on it, and the robot guesses. */
export interface Guess { word: string; /** Percent. */ sure: number }
export interface Guesses { reply: string; guesses: Guess[] }
/** One sentence of the player and what the robot made of it. */
export interface Try extends Guesses { clue: string }

export const CLUE_LENGTH = 110;
/** From this try on a second thought of the robot counts as well. */
export const LENIENT = 4;
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The word of the clue that is not allowed, as the player has written it. An entry may name several stems: "answer/reply". Short ones only count at the edges of a word. */
export function forbidden(clue: string, word: string, banned: string[]): string | undefined {
  const stems = [...word.split(' '), ...banned.flatMap((b) => b.split('/'))].map((s) => s.toLowerCase());
  // Letters one by one would spell the word.
  const tokens = clue.replace(/(?<!\p{L})\p{L}(?:[\s.,-]+\p{L}(?!\p{L}))+/gu, (m) => m.replace(/[^\p{L}]/gu, '')).match(/\p{L}+/gu) ?? [];
  return tokens.find((token) => stems.some((stem) => {
    const short = stem.length < 4, x = short ? token.toLowerCase() : fold(token), s = short ? stem : fold(stem);
    return s.length > 4 ? x.includes(s) : (x.startsWith(s) && x.length <= s.length + 3) || (x.endsWith(s) && x.length >= s.length + 3);
  }));
}

export const GUESS_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['guesses', 'reply'],
  properties: { guesses: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['word', 'sure'], properties: { word: { type: 'string' }, sure: { type: 'integer' } } } }, reply: { type: 'string' } },
};
/** Keeps what has the right form: at most three different words, the surest first. Not every gateway holds to the schema. */
export function readGuesses(raw: { guesses?: unknown; reply?: unknown }): Guesses {
  const list = (Array.isArray(raw.guesses) ? raw.guesses : []).flatMap((g: { word?: unknown; sure?: unknown } | null) => {
    const word = typeof g?.word === 'string' ? g.word.replace(/[^\p{L}\p{N} '’-]/gu, '').trim().slice(0, 24) : '';
    return word ? [{ word, sure: Math.round(Math.min(99, Math.max(1, Number(g!.sure) || 1))) }] : [];
  });
  return { guesses: list.filter((g, i) => list.findIndex((x) => fold(x.word) === fold(g.word)) === i).slice(0, 3), reply: typeof raw.reply === 'string' ? raw.reply.slice(0, 160) : '' };
}
