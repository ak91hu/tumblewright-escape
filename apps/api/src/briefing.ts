/** Room 3: what the game, the server and the assistant exchange about the pile of papers. The papers themselves are in packages/vault. */
export interface BriefingDoc {
  id: string; kind: 'mail' | 'notes' | 'table' | 'document'; title: string; from: string; date: string; subject?: string;
  text?: string; pages?: string[]; columns?: string[]; rows?: string[][];
}
export interface Statement { value: string; source: string; day: string }
export interface BriefingAnswer {
  reply: string;
  facts: string[] | null;
  problem: string[] | null;
  conflicts: { about: string; first: Statement; second: Statement; advice: string }[] | null;
  report: { title: string; text: string } | null;
  actions: { task: string; due: string; why: string }[] | null;
}
export interface FinalReport { title: string; summary: string; sections: { heading: string; text: string; from: string[] }[] }
/** A figure that two documents state differently; the player picks one. */
export interface Choice { id: string; label: string; options: { value: string; day: string; doc: string }[] }
export interface TaskOption { id: string; label: string }
/** A passage of a document that went into the report. `ok` is false for the figure that turned out to be outdated. */
export interface Mark { doc: string; text: string; topic: string; ok: boolean }

export const PARTS = ['facts', 'problem', 'conflicts', 'report', 'actions'] as const;
export type Part = (typeof PARTS)[number];

const object = (properties: Record<string, object>) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const text = { type: 'string' }, maybe = (schema: object) => ({ anyOf: [{ type: 'null' }, schema] }), list = (items: object) => ({ type: 'array', items }), statement = object({ value: text, source: text, day: text });
/** The limits on the number of items are kept by the server: not every gateway knows them. */
export const ANSWER_SCHEMA = object({
  reply: text, facts: maybe(list(text)), problem: maybe(list(text)),
  conflicts: maybe(list(object({ about: text, first: statement, second: statement, advice: text }))),
  report: maybe(object({ title: text, text })),
  actions: maybe(list(object({ task: text, due: text, why: text }))),
});
export const REPORT_SCHEMA = (ids: string[]) => object({ title: text, summary: text, sections: list(object({ heading: text, text, from: list({ type: 'string', enum: ids }) })) });
