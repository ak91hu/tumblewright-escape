import { Fragment, type ReactNode } from 'react';
import type { BriefingDoc, Mark } from '../../../api/src/briefing.ts';
import { t } from '../i18n';

/** Text with the passages that went into the report. */
export function marked(text: string, marks: Mark[]): ReactNode {
  const list = [...new Map(marks.filter((m) => text.includes(m.text)).map((m) => [m.text, m])).values()].sort((a, b) => b.text.length - a.text.length);
  if (!list.length) return text;
  // A plain number is marked only where it is not part of a date.
  const at = new RegExp(`(${list.map((m) => (/^\d+$/.test(m.text) ? `(?<!(?:September|October) )${m.text}` : m.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('|')})(?!\\d)`, 'g');
  return text.split(at).map((part, i) => { const m = i % 2 ? list.find((x) => x.text === part) : undefined; return m ? <mark key={i} className={m.ok ? '' : 'old'} title={t(m.ok ? 'bf.markUsed' : 'bf.markOld')}>{part}</mark> : <Fragment key={i}>{part}</Fragment>; });
}

/** One document of the pile, in its own look. All sizes follow the font size of the parent. */
export function Sheet({ doc, marks = [] }: { doc: BriefingDoc; marks?: Mark[] }) {
  const own = marks.filter((m) => m.doc === doc.id), show = (s: string) => marked(s, own);
  if (doc.kind === 'notes') return <div className="sheet notes">{doc.pages!.map((p, i) => <div className="leaf" key={i}>{p.split('\n').map((line, k) => <p key={k} className={/!!|\?\?/.test(line) ? 'loud' : ''}>{show(line)}</p>)}<i>{i + 1}</i></div>)}</div>;
  if (doc.kind === 'table') return (
    <div className="sheet list"><h4>{doc.title}</h4><table><thead><tr>{doc.columns!.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>{doc.rows!.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{show(c)}</td>)}</tr>)}</tbody></table></div>
  );
  return (
    <div className={`sheet ${doc.kind}`}>
      {doc.kind === 'mail' ? <dl><dt>{t('mail.from')}</dt><dd>{doc.from}</dd><dt>{t('bf.date')}</dt><dd>{doc.date}</dd><dt>{t('mail.subject')}</dt><dd><b>{doc.subject}</b></dd></dl> : <header><b>{doc.subject}</b><span>{doc.from} · {doc.date}</span></header>}
      {doc.text!.split('\n\n').map((p, i) => <p key={i} className={doc.kind === 'document' && /^\d\./.test(p) ? 'part' : ''}>{show(p)}</p>)}
    </div>
  );
}
/** Words of a document, as a reader counts them. */
export const wordsOf = (d: BriefingDoc) => [d.subject ?? '', d.text ?? '', ...(d.pages ?? []), ...(d.columns ?? []), ...(d.rows ?? []).flat()].join(' ').split(/\s+/).filter((w) => /\w/.test(w)).length;
