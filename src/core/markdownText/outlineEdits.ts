import type { TextChange } from './frontmatter';
import type { OutlineNode } from './outlineTree';

/**
 * Правки майнд-карты из вида на доске (ТЗ, раздел 6А; ADR 0014): каждая меняет только строки
 * своей ветки, остальной Markdown остаётся как был.
 */

const oneLine = (value: string) => value.replace(/\s*\r?\n\s*/g, ' ').trim();

/** Переименовать узел; у корня-названия документа текста в списке нет — null. */
export function renameNodeChange(node: OutlineNode, value: string): TextChange | null {
  if (node.kind === 'virtual') return null;
  return { from: node.textFrom, to: node.textTo, insert: oneLine(value) };
}

/** Новая ветка внутри узла — последней среди его детей. */
export function addChildChange(node: OutlineNode, value: string): TextChange {
  const last = node.children[node.children.length - 1];
  if (node.kind !== 'item') {
    // У заголовка и названия документа дети — пункты верхнего уровня.
    const at = last?.end ?? node.textTo;
    const marker = last?.marker ?? '-';
    return { from: at, to: at, insert: `\n${last?.indent ?? ''}${marker} ${oneLine(value)}` };
  }
  const indent = last?.indent ?? `${node.indent}  `;
  const marker = last?.marker ?? node.marker;
  return { from: node.end, to: node.end, insert: `\n${indent}${marker} ${oneLine(value)}` };
}

/** Новая ветка рядом — сразу после узла со всеми его детьми; у корня — null. */
export function addSiblingChange(node: OutlineNode, value: string): TextChange | null {
  if (node.kind !== 'item') return null;
  return {
    from: node.end,
    to: node.end,
    insert: `\n${node.indent}${node.marker} ${oneLine(value)}`,
  };
}

/** Удалить ветку со всеми детьми; корень не удаляется — null. */
export function removeNodeChange(text: string, node: OutlineNode): TextChange | null {
  if (node.kind !== 'item') return null;
  if (node.from > 0) return { from: node.from - 1, to: node.end, insert: '' };
  const to = text.charAt(node.end) === '\n' ? node.end + 1 : node.end;
  return { from: 0, to, insert: '' };
}

/** Начало строки ветки, которую добавит правка: чтобы сразу выделить её и править название. */
export function addedNodeStart(change: TextChange): number {
  return change.from + 1;
}
