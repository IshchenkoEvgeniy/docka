import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { EditorSelection, type EditorState, type TransactionSpec } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { pickAndInsert } from './mediaInput';
import { t, type TranslationKey } from '../../../i18n';

/** Меню «/»: вставка блока Markdown в начало строки или после пробела (ТЗ, раздел 6А). */

interface SlashItem {
  readonly id: string;
  readonly label: TranslationKey;
  readonly snippet: () => Snippet;
  /** Действие вместо вставки текста (выбор файла). */
  readonly run?: (view: EditorView) => void;
}

interface Snippet {
  readonly before: string;
  readonly after?: string;
}

const ITEMS: readonly SlashItem[] = [
  { id: 'text', label: 'documents.slash.text', snippet: () => ({ before: '' }) },
  { id: 'h1', label: 'documents.slash.heading1', snippet: () => ({ before: '# ' }) },
  { id: 'h2', label: 'documents.slash.heading2', snippet: () => ({ before: '## ' }) },
  { id: 'h3', label: 'documents.slash.heading3', snippet: () => ({ before: '### ' }) },
  { id: 'h4', label: 'documents.slash.heading4', snippet: () => ({ before: '#### ' }) },
  { id: 'bullet', label: 'documents.slash.bullet', snippet: () => ({ before: '- ' }) },
  { id: 'numbered', label: 'documents.slash.numbered', snippet: () => ({ before: '1. ' }) },
  { id: 'task', label: 'documents.slash.task', snippet: () => ({ before: '- [ ] ' }) },
  { id: 'quote', label: 'documents.slash.quote', snippet: () => ({ before: '> ' }) },
  { id: 'callout', label: 'documents.slash.callout', snippet: () => ({ before: '> [!note]\n> ' }) },
  {
    id: 'table',
    label: 'documents.slash.table',
    snippet: () => {
      const column = (n: number) => t('documents.slash.tableColumn', { n });
      return { before: `| ${column(1)} | ${column(2)} |\n| --- | --- |\n|   |   |\n\n` };
    },
  },
  {
    id: 'code',
    label: 'documents.slash.code',
    snippet: () => ({ before: '```\n', after: '\n```' }),
  },
  // Разделитель в начале документа не должен открывать YAML-блок свойств.
  { id: 'divider', label: 'documents.slash.divider', snippet: () => ({ before: '***\n\n' }) },
  {
    id: 'file',
    label: 'documents.slash.file',
    snippet: () => ({ before: '' }),
    run: (view) => {
      void pickAndInsert(view);
    },
  },
];

const symbols: Readonly<Record<string, readonly [string, string]>> = {
  text: ['T', ''],
  h1: ['H₁', '#'],
  h2: ['H₂', '##'],
  h3: ['H₃', '###'],
  h4: ['H₄', '####'],
  bullet: ['≡', '-'],
  numbered: ['¹₂', '1.'],
  task: ['☑', '- [ ]'],
  quote: ['❯', '>'],
  callout: ['◇', '> [!note]'],
  table: ['▦', '|…|'],
  code: ['‹›', '```'],
  divider: ['―', '***'],
  file: ['↥', ''],
};

export function slashOption(option: Completion, kind: 'icon' | 'hint'): HTMLElement | null {
  const info = symbols[option.type?.replace(/^document-slash-/, '') ?? ''];
  if (info === undefined || !option.type?.startsWith('document-slash-')) return null;
  const span = document.createElement(kind === 'icon' ? 'span' : 'kbd');
  span.className = `document-command-${kind}`;
  span.textContent = info[kind === 'icon' ? 0 : 1];
  span.setAttribute('aria-hidden', 'true');
  return span;
}

/** Пустой маркер разметки не должен становиться первой строкой нового блока. */
const EMPTY_PREFIX = /^[ \t]*(?:(?:[-+*]|\d+[.)])\s+(?:\[[ xX]\]\s*)?|#{1,6}\s+|(?:>\s*)+)?$/u;

function blockInsertion(
  state: EditorState,
  item: SlashItem,
  from: number,
  to: number,
): TransactionSpec {
  const line = state.doc.lineAt(from);
  const prefix = state.sliceDoc(line.from, from);
  const start = EMPTY_PREFIX.test(prefix) ? line.from : from;
  const previous = line.number > 1 ? state.doc.line(line.number - 1).text.trim() : '';
  const needsBlank = item.id === 'table' || item.id === 'divider';
  const leading = start > line.from ? '\n\n' : needsBlank && previous !== '' ? '\n' : '';
  // GFM захватывает следующую строку как строку таблицы, если за таблицей нет пустой строки.
  const tail = state.sliceDoc(to, line.to);
  const { before, after = '' } = item.snippet();
  const text = before + after;
  // Текст справа от команды остаётся отдельным абзацем. Курсор после таблицы остаётся
  // на свободной строке, даже если команда была вставлена перед существующим текстом.
  const trailing = tail.trim() === '' ? '' : '\n\n';
  return {
    changes: { from: start, to, insert: leading + text + trailing },
    selection: EditorSelection.cursor(start + leading.length + before.length),
    userEvent: 'input.complete',
    scrollIntoView: true,
  };
}

function applySnippet(item: SlashItem) {
  return (view: EditorView, _completion: Completion, from: number, to: number): void => {
    if (item.run !== undefined) {
      view.dispatch({ changes: { from, to }, userEvent: 'input.complete' });
      item.run(view);
      return;
    }
    view.dispatch(blockInsertion(view.state, item, from, to));
  };
}

/** Пункты меню, подходящие к набранному после «/». */
export function slashItems(query: string): SlashItem[] {
  const needle = query.toLocaleLowerCase();
  return ITEMS.filter((item) => t(item.label).toLocaleLowerCase().includes(needle));
}

/** Источник подсказок: «/» в начале строки или после пробела и буквы после него. */
export function slashCompletions(context: CompletionContext): CompletionResult | null {
  if (context.state.readOnly) return null;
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
      type: `document-slash-${item.id}`,
      apply: applySnippet(item),
    })),
  };
}
