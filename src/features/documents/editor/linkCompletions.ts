import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { EditorSelection } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { linkTextFor } from '../../../core';
import { linkSupport } from './linkSupport';

/** Вставка названия цели: закрывающие `]]` добавляются, если их ещё нет. */
function applyLink(text: string) {
  return (view: EditorView, _completion: Completion, from: number, to: number): void => {
    const closed = view.state.sliceDoc(to, to + 2) === ']]';
    const insert = closed ? text : `${text}]]`;
    view.dispatch({
      changes: { from, to, insert },
      selection: EditorSelection.cursor(from + text.length + 2),
      userEvent: 'input.complete',
    });
  };
}

/** Подсказки после `[[`: документы, сущности и доски проекта (ТЗ, раздел 6А). */
export function linkCompletions(context: CompletionContext): CompletionResult | null {
  const match = context.matchBefore(/\[\[[^[\]|#\n]*$/);
  if (match === null) return null;
  const { candidates } = context.state.facet(linkSupport);
  if (candidates.length === 0) return null;
  return {
    from: match.from + 2,
    validFor: /^[^[\]|#\n]*$/,
    options: candidates.map((candidate) => {
      const text = linkTextFor(candidate, candidates);
      return { label: text, detail: candidate.qualifier, apply: applyLink(text) };
    }),
  };
}
