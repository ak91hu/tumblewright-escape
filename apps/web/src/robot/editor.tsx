import * as monaco from 'monaco-editor/editor/editor.api.js';
import 'monaco-editor/languages/definitions/javascript/register.js';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import { useEffect, useRef } from 'react';

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
monaco.editor.defineTheme('tumblewright', {
  base: 'vs-dark', inherit: true, rules: [{ token: 'keyword', foreground: 'c792ea' }, { token: 'comment', foreground: '8b877e' }, { token: 'identifier', foreground: 'e8e4da' }, { token: 'string', foreground: 'a5d6a7' }, { token: 'number', foreground: 'e2b04a' }],
  colors: { 'editor.background': '#0d1013', 'editorLineNumber.foreground': '#6d6a63', 'editorGutter.background': '#0d1013', 'editor.lineHighlightBorder': '#0d1013' },
});

/** The model may use the line ends of the clipboard; the page works with plain line feeds. */
const read = (e: monaco.editor.IStandaloneCodeEditor) => e.getValue({ lineEnding: '\n', preserveBOM: false });

export default function Editor({ value, onChange, errorLine, label, fontSize }: { value: string; onChange(v: string): void; errorLine?: number; label: string; fontSize: number }) {
  const host = useRef<HTMLDivElement>(null), editor = useRef<monaco.editor.IStandaloneCodeEditor>(undefined), change = useRef(onChange), marks = useRef<monaco.editor.IEditorDecorationsCollection>(undefined);
  change.current = onChange;
  useEffect(() => {
    const e = monaco.editor.create(host.current!, {
      value, language: 'javascript', theme: 'tumblewright', automaticLayout: true, minimap: { enabled: false }, fontFamily: "'JetBrains Mono Variable', monospace", fontSize, lineNumbersMinChars: 3,
      scrollBeyondLastLine: false, padding: { top: 12, bottom: 12 }, tabSize: 2, ariaLabel: label, wordWrap: 'on', overviewRulerLanes: 0, renderLineHighlight: 'none', contextmenu: false, quickSuggestions: false, suggestOnTriggerCharacters: false,
    });
    editor.current = e;
    marks.current = e.createDecorationsCollection();
    const sub = e.onDidChangeModelContent(() => change.current(read(e)));
    return () => { sub.dispose(); e.dispose(); };
  }, []);
  useEffect(() => { if (editor.current && read(editor.current) !== value) editor.current.setValue(value); }, [value]);
  useEffect(() => {
    marks.current?.set(errorLine ? [{ range: new monaco.Range(errorLine, 1, errorLine, 1), options: { isWholeLine: true, className: 'error-line', linesDecorationsClassName: 'error-mark' } }] : []);
    if (errorLine) editor.current?.revealLineInCenterIfOutsideViewport(errorLine);
  }, [errorLine, value]);
  return <div className="editor" ref={host} />;
}
