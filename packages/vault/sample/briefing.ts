/** A small sample pile for room 3. The hosted game makes a new one for every session; its generator is in the sealed vault. */
import type { Lang } from '../../../apps/api/src/texts.ts';
import type { BriefingAnswer, BriefingDoc, Choice, FinalReport, Mark, TaskOption } from '../../../apps/api/src/briefing.ts';

interface Claim { value: string; day: string; doc: string }
interface Dispute { id: string; label: string; claims: [Claim, Claim]; right: string }
interface Job { id: string; label: string; due: string; urgent: boolean }
export interface Case { lang: Lang; docs: BriefingDoc[]; disputes: Dispute[]; jobs: Job[]; marks: Mark[] }

const letter = (id: string, title: string, text: string): BriefingDoc => ({ id, kind: 'mail', title, from: `${id}@tumblewright.example`, date: 'September 24', subject: title, text });
export function makeCase(_seed: string, lang: Lang = 'en'): Case {
  const disputes: Dispute[] = [['launch', 'Launch date', 'October 5', 'October 7', 'sales'], ['robots', 'Robots ready to ship', '31', '40', 'operations'], ['budget', 'Rollout budget', '$150,000', '$180,000', 'notes']]
    .map(([id, label, first, second, doc]) => ({ id, label, right: first, claims: [{ value: first, day: 'September 24', doc: 'status' }, { value: second, day: 'September 1', doc }] }));
  const jobs: Job[] = Array.from({ length: 7 }, (_, i) => ({ id: `task${i + 1}`, label: `Sample task ${i + 1}`, due: i < 3 ? 'September 25' : 'October 2', urgent: i < 3 }));
  const said = (id: string) => disputes.flatMap((d) => d.claims.filter((c) => c.doc === id).map((c) => `${d.label}: ${c.value} (as of ${c.day})`)).join('\n');
  return {
    lang, disputes, jobs, marks: disputes.flatMap((d) => d.claims.map((c) => ({ doc: c.doc, text: c.value, topic: d.id, ok: c.value === d.right }))),
    docs: [
      letter('sales', 'Sample mail 1', `Hello,\n\n${said('sales')}`), letter('operations', 'Sample mail 2', `Hello,\n\n${said('operations')}`), letter('customer', 'Sample mail 3', 'Hello,\n\nthis is a sample.'),
      { id: 'notes', kind: 'notes', title: 'Sample notes', from: 'the director', date: 'September 1', pages: [said('notes'), jobs.map((j) => `${j.label}: ${j.due}`).join('\n')] },
      { id: 'table', kind: 'table', title: 'Sample list', from: 'Accounts', date: 'September 24', columns: ['Customer', 'Robots'], rows: [['Sample 1', '2'], ['Sample 2', '3']] },
      { id: 'status', kind: 'document', title: 'Sample report', from: 'Project office', date: 'September 24', subject: 'Sample report', text: said('status') },
    ],
  };
}
export const asText = (d: BriefingDoc) => `[${d.id}] ${d.title} (${d.date})\n${d.text ?? d.pages?.join('\n') ?? [d.columns!, ...d.rows!].map((r) => r.join(' | ')).join('\n')}`;
export const foundIn = (c: Case, a: BriefingAnswer): string[] => c.disputes.filter((d) => a.conflicts?.some((x) => d.claims.every((k) => JSON.stringify(x).includes(k.value)))).map((d) => d.id);
export const tasksIn = (c: Case, a: BriefingAnswer): string[] => (a.actions ?? []).flatMap((x) => c.jobs.find((j) => x.task.includes(j.label))?.id ?? []);
export const choicesOf = (c: Case, found: string[]): Choice[] => c.disputes.filter((d) => found.includes(d.id)).map(({ id, label, claims }) => ({ id, label, options: claims }));
export const tasksOf = (c: Case): TaskOption[] => c.jobs.map(({ id, label }) => ({ id, label }));
export const review = (c: Case, values: Record<string, unknown>, tasks: string[]) => ({ figures: c.disputes.filter((d) => values[d.id] !== d.right).length, tasks: c.jobs.filter((j) => j.urgent && !tasks.includes(j.id)).length });
export const nextSteps = (c: Case) => c.jobs.filter((j) => j.urgent).map((j) => ({ task: j.label, due: j.due }));
export const decisionsText = (c: Case) => c.disputes.map((d) => `${d.label}: ${d.right}`).join('\n');
export const sound = (c: Case, r: FinalReport) => c.disputes.every((d) => JSON.stringify(r).includes(d.right));
export const plainReport = (c: Case): FinalReport => ({
  title: 'Sample report', summary: 'This copy of the game holds sample texts.',
  sections: ['Launch', 'Customers', 'Budget', 'Risks'].map((heading, i) => ({ heading, text: c.disputes[i] ? `${c.disputes[i].label}: ${c.disputes[i].right}.` : 'Nothing to report.', from: ['status'] })),
});
/** The stand-in gives every part at once. */
export const simulatedBriefing = (c: Case, _request: string, ids: string[]): BriefingAnswer => ({
  reply: 'This copy of the game has a stand-in assistant.', facts: ['A sample fact.'], problem: ['A sample point.'], report: { title: 'Sample draft', text: 'A sample draft.' }, actions: nextSteps(c).map((s) => ({ ...s, why: 'A sample reason.' })),
  conflicts: c.disputes.filter((d) => d.claims.every((k) => ids.includes(k.doc))).map((d) => ({ about: d.label, first: { value: d.claims[0].value, source: d.claims[0].doc, day: d.claims[0].day }, second: { value: d.claims[1].value, source: d.claims[1].doc, day: d.claims[1].day }, advice: 'A sample note.' })),
});
