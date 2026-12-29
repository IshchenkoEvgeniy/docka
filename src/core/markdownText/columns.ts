import type { BlockRange } from './blocks';
import type { TextChange } from './frontmatter';
import { codeLines, outlineTree, type OutlineNode } from './outlineTree';

/**
 * Вид «колонки» (ТЗ, раздел 6А; ADR 0014): раздел с подзаголовками — подзаголовок колонка,
 * пункты под ним — карточки; или список — пункты верхнего уровня колонки, вложенные — карточки.
 */
export interface ColumnsColumn {
  readonly title: string;
  /** Узел колонки: подзаголовок или пункт списка. */
  readonly node: OutlineNode;
  readonly cards: readonly OutlineNode[];
}

const SUBHEADING = /^\s{0,3}(#{1,6})\s+/;

/** Колонки из подзаголовков раздела. */
function headingColumns(text: string, block: BlockRange): ColumnsColumn[] {
  const firstLineEnd = text.indexOf('\n', block.from);
  const top = SUBHEADING.exec(text.slice(block.from, firstLineEnd < 0 ? block.to : firstLineEnd));
  const level = top?.[1]?.length ?? 0;
  const starts: number[] = [];
  const isCode = codeLines();
  let from = block.from;
  for (const line of text.slice(block.from, block.to).split('\n')) {
    const match = isCode(line) ? null : SUBHEADING.exec(line);
    if (match !== null && (match[1]?.length ?? 0) > level && from > block.from) starts.push(from);
    from += line.length + 1;
  }
  return starts.flatMap((start, index) => {
    const end = (starts[index + 1] ?? block.to + 1) - 1;
    const node = outlineTree(text, { from: start, to: Math.min(end, block.to) }, '');
    return node?.kind === 'heading' ? [{ title: node.text, node, cards: node.children }] : [];
  });
}

/** Колонки блока; null — нет ни подзаголовков, ни вложенного списка. */
export function blockColumns(text: string, block: BlockRange): ColumnsColumn[] | null {
  const fromHeadings = headingColumns(text, block);
  if (fromHeadings.length > 0) return fromHeadings;
  const tree = outlineTree(text, block, '');
  if (tree === null) return null;
  const columns = tree.kind === 'item' ? [tree] : tree.children;
  if (columns.length === 0) return null;
  return columns.map((node) => ({ title: node.text, node, cards: node.children }));
}

/** Отступ карточек колонки: как у существующих, иначе — на уровень глубже пункта колонки. */
function cardIndent(column: ColumnsColumn): string {
  const first = column.cards[0];
  if (first !== undefined) return first.indent;
  return column.node.kind === 'item' ? `${column.node.indent}  ` : '';
}

/** Конец колонки: после последней карточки или после строки самой колонки. */
function columnEnd(column: ColumnsColumn): number {
  const last = column.cards[column.cards.length - 1];
  return last?.end ?? (column.node.kind === 'item' ? column.node.end : column.node.textTo);
}

/**
 * Перенос карточки (со вложенными) в конец другой колонки: две правки, применяемые одной
 * транзакцией от конца текста к началу. Отступ строк подгоняется под новую колонку.
 */
export function moveCardChanges(
  text: string,
  card: OutlineNode,
  target: ColumnsColumn,
): TextChange[] {
  const indent = cardIndent(target);
  const lines = text
    .slice(card.from, card.end)
    .split('\n')
    .map((line) => (line.startsWith(card.indent) ? indent + line.slice(card.indent.length) : line));
  const at = columnEnd(target);
  const insert: TextChange = { from: at, to: at, insert: `\n${lines.join('\n')}` };
  const remove: TextChange =
    card.from > 0
      ? { from: card.from - 1, to: card.end, insert: '' }
      : { from: 0, to: card.end + 1, insert: '' };
  // Правки не пересекаются: сначала применяется та, что дальше от начала текста.
  return at > card.from ? [insert, remove] : [remove, insert];
}

/** Новая карточка в конце колонки. */
export function addCardChange(column: ColumnsColumn, value: string): TextChange {
  const at = columnEnd(column);
  const marker = column.cards[0]?.marker ?? column.node.marker;
  return {
    from: at,
    to: at,
    insert: `\n${cardIndent(column)}${marker} ${value.replace(/\s*\n\s*/g, ' ').trim()}`,
  };
}
