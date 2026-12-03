import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { linkSupport } from './linkSupport';

/** Подсказки тегов проекта после «#» (не в начале заголовка: там после «#» идёт пробел). */
export function tagCompletions(context: CompletionContext): CompletionResult | null {
  const match = context.matchBefore(/(?:^|\s)#[\p{L}\p{N}_\-/]+$/u);
  if (match === null) return null;
  const { tags } = context.state.facet(linkSupport);
  if (tags.length === 0) return null;
  const hash = match.from + match.text.indexOf('#');
  return {
    from: hash + 1,
    validFor: /^[\p{L}\p{N}_\-/]*$/u,
    options: tags.map((name) => ({ label: name, type: 'keyword' })),
  };
}
