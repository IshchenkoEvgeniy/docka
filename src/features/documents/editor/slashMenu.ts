import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { EditorSelection } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { pickAndInsert } from './mediaInput';
import { t, type TranslationKey } from '../../../i18n';

/** Меню «/»: вставка блока Markdown в начало строки или после пробела (ТЗ, раздел 6А). */

interface SlashItem {
  readonly id: string;
  readonly label: TranslationKey;
  /** Текст блока; «|» — где окажется курсор. */
  readonly snippet: () => string;
  /** Действие вместо вставки текста (выбор файла). */
  readonly run?: (view: EditorView) => void;
}

const ITEMS: readonly SlashItem[] = [
  { id: 'h1', label: 'documents.slash.heading1', snippet: () => '# |' },
  { id: 'h2', label: 'documents.slash.heading2', snippet: () => '## |' },
  { id: 'h3', label: 'documents.slash.heading3', snippet: () => '### |' },
  { id: 'bullet', label: 'documents.slash.bullet', snippet: () => '- |' },
  { id: 'numbered', label: 'documents.slash.numbered', snippet: () => '1. |' },
  { id: 'task', label: 'documents.slash.task', snippet: () => '- [ ] |' },
  { id: 'quote', label: 'documents.slash.quote', snippet: () => '> |' },
  { id: 'callout', label: 'documents.slash.callout', snippet: () => '> [!note] |' },
  {
    id: 'table',
    label: 'documents.slash.table',
    snippet: () => {
      const column = (n: number) => t('documents.slash.tableColumn', { n });
      return `| ${column(1)} | ${column(2)} |\n| --- | --- |\n| | |`;
    },
  },
  { id: 'code', label: 'documents.slash.code', snippet: () => '```\n|\n```' },
  { id: 'divider', label: 'documents.slash.divider', snippet: () => '---\n|' },
  {
    id: 'file',
    label: 'documents.slash.file',
    snippet: () => '|',
    run: (view) => {
      void pickAndInsert(view);
    },
  },
];

function applySnippet(snippet: string, run?: (view: EditorView) => void) {
  return (view: EditorView, _completion: Completion, from: number, to: number): void => {
    if (run !== undefined) {
      view.dispatch({ changes: { from, to }, userEvent: 'input.complete' });
      run(view);
      return;
    }
    const cursor = snippet.indexOf('|');
    const text = snippet.replace('|', '');
    view.dispatch({
      changes: { from, to, insert: text },
      selection: EditorSelection.cursor(from + (cursor < 0 ? text.length : cursor)),
      userEvent: 'input.complete',
    });
  };
}

/** Пункты меню, подходящие к набранному после «/». */
export function slashItems(query: string): SlashItem[] {
  const needle = query.toLocaleLowerCase();
  return ITEMS.filter((item) => t(item.label).toLocaleLowerCase().includes(needle));
}

/** Источник подсказок: «/» в начале строки или после пробела и буквы после него. */
export function slashCompletions(context: CompletionContext): CompletionResult | null {
  const match = context.matchBefore(/(?:^|\s)\/[\p{L}\d]*$/u);
  if (match === null) return null;
  const slash = match.from + match.text.indexOf('/');
  const items = slashItems(context.state.sliceDoc(slash + 1, context.pos));
  if (items.length === 0) return null;
  return {
    from: slash,
    filter: false,
    options: items.map((item) => ({
      label: t(item.label),
      apply: applySnippet(item.snippet(), item.run),
    })),
  };
}
