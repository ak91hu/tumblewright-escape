/** Room 6: the parts of a poster. The game draws them, the assistant fills them in, the server compares them. */
export const PARTS_OF = {
  subject: ['robot', 'letter', 'clock', 'cup', 'bicycle', 'lighthouse', 'cat', 'key'],
  colour: ['red', 'blue', 'green', 'yellow', 'black', 'pink'],
  sky: ['sun', 'moon', 'rain', 'snow'],
  count: ['one', 'two', 'three', 'five'],
  look: ['paper', 'lines', 'pixels', 'dots'],
  place: ['left', 'middle', 'right'],
  edge: ['none', 'stripes', 'solid', 'waves'],
} as const;
type Listed = typeof PARTS_OF;
export type Feature = keyof Listed | 'word';
export type Poster = { [K in keyof Listed]: Listed[K][number] } & { word: string };
/** What the assistant took from a request. Null: the request does not say it. */
export type Wish = { [K in Feature]: Poster[K] | null } & { reply: string };
/** `guess`: nobody has said it. `other`: it was said, but it does not match. */
export type Mark = 'match' | 'guess' | 'other';
export interface Commission { features: Feature[]; target: Poster; limit: number }

export const WORD_LENGTH = 14;
export const cleanWord = (word: string) => word.toUpperCase().replace(/[^\p{L}\p{N} !?&'.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, WORD_LENGTH).trim();
const maybe = (schema: object) => ({ anyOf: [{ type: 'null' }, schema] });
const fields = { ...Object.fromEntries(Object.entries(PARTS_OF).map(([k, values]) => [k, maybe({ type: 'string', enum: [...values] })])), word: maybe({ type: 'string' }), reply: { type: 'string' } };
export const WISH_SCHEMA = { type: 'object', additionalProperties: false, required: Object.keys(fields), properties: fields };
/** Keeps what has the right form. Not every gateway holds to the schema. */
export function readWish(raw: Partial<Record<Feature | 'reply', unknown>>): Wish {
  const listed = Object.fromEntries(Object.entries(PARTS_OF).map(([k, values]) => [k, (values as readonly unknown[]).includes(raw[k as Feature]) ? raw[k as Feature] : null]));
  return { ...listed, word: (typeof raw.word === 'string' && cleanWord(raw.word)) || null, reply: typeof raw.reply === 'string' ? raw.reply.slice(0, 200) : '' } as Wish;
}
