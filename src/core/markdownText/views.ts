import type { BlockRange } from './blocks';
import type { TextChange } from './frontmatter';
import { parseMarkdown } from './parse';

/**
 * Данные видов карточки блока (ТЗ, раздел 6А; ADR 0014): задачи для «чек-листа» и ячейки для
 * «таблицы» — с позициями в тексте, чтобы правка на доске меняла ровно свой кусок текста.
 */

export interface TaskItem {
  readonly text: string;
  readonly checked: boolean;
  /** Позиция знака внутри `[ ]`: пробел или x. */
  readonly mark: number;
  /** Вложенность пункта (по отступу). */
  readonly depth: number;
}

/** Задачи блока по порядку. */
export function blockTasks(text: string, block: BlockRange): TaskItem[] {
  const tasks: TaskItem[] = [];
  parseMarkdown(text).iterate({
    from: block.from,
    to: block.to,
    enter: (node) => {
      if (node.name !== 'TaskMarker') return undefined;
      const lineStart = text.lastIndexOf('\n', node.from - 1) + 1;
      const lineEnd = text.indexOf('\n', node.to);
      const rest = text.slice(node.to, lineEnd < 0 ? text.length : lineEnd);
      tasks.push({
        text: rest.replace(/\s+\^[A-Za-z0-9-]{1,64}\s*$/, '').trim(),
        checked: /x/i.test(text.charAt(node.from + 1)),
        mark: node.from + 1,
        depth: Math.floor(text.slice(lineStart, node.from).search(/\S/) / 2),
      });
      return false;
    },
  });
  return tasks;
}

/** Отметка задачи на доске: `[ ]` ↔ `[x]`. */
export function toggleTaskChange(task: TaskItem): TextChange {
  return { from: task.mark, to: task.mark + 1, insert: task.checked ? ' ' : 'x' };
}

export interface TableCell {
  readonly text: string;
  /** Содержимое ячейки без пробелов вокруг (пустая ячейка — точка между пробелами). */
  readonly from: number;
  readonly to: number;
}

export interface BlockTable {
  readonly header: readonly TableCell[];
  readonly rows: readonly (readonly TableCell[])[];
}

const DELIMITER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/** Ячейки строки таблицы: разделители `|`, кроме экранированных `\|`. */
function cells(line: string, offset: number): TableCell[] {
  const bounds: number[] = [];
  let escaped = false;
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '|' && !escaped) bounds.push(index);
    escaped = !escaped && line[index] === '\\';
  }
  if (bounds[0] !== line.length - line.trimStart().length) bounds.unshift(-1);
  if (bounds.at(-1) !== line.trimEnd().length - 1 || bounds.length < 2) bounds.push(line.length);
  const result: TableCell[] = [];
  for (let index = 0; index + 1 < bounds.length; index += 1) {
    const start = (bounds[index] ?? 0) + 1;
    const end = bounds[index + 1] ?? line.length;
    const raw = line.slice(start, end);
    const lead = raw.length - raw.trimStart().length;
    const content = raw.trim();
    const from = offset + start + (content === '' ? Math.min(1, raw.length) : lead);
    result.push({ text: content.replace(/\\([\\|])/g, '$1'), from, to: from + content.length });
  }
  return result;
}

/** Первая таблица блока; null — в блоке нет таблицы. */
export function blockTable(text: string, block: BlockRange): BlockTable | null {
  const lines: { text: string; from: number }[] = [];
  let from = block.from;
  for (const line of text.slice(block.from, block.to).split('\n')) {
    lines.push({ text: line, from });
    from += line.length + 1;
  }
  const delimiter = lines.findIndex((line, index) => index > 0 && DELIMITER.test(line.text));
  const head = lines[delimiter - 1];
  if (delimiter < 0 || !head?.text.includes('|')) return null;
  const rows: TableCell[][] = [];
  for (const line of lines.slice(delimiter + 1)) {
    if (!line.text.includes('|') || /^\s*\^[A-Za-z0-9-]+\s*$/.test(line.text)) break;
    rows.push(cells(line.text, line.from));
  }
  return { header: cells(head.text, head.from), rows };
}

/** Новое содержимое ячейки; `|` экранируется, переводы строк заменяются пробелом. */
export function cellChange(cell: TableCell, value: string): TextChange {
  return { from: cell.from, to: cell.to, insert: escapeTableCell(value) };
}

export function escapeTableCell(value: string): string {
  return value
    .replace(/\r\n?|\n/g, ' ')
    .replace(/[\\|]/g, '\\$&')
    .trim();
}
