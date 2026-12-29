import type { BlockRange } from './blocks';

/**
 * Вложенный список блока деревом — для вида «майнд-карта» (ТЗ, раздел 6А; ADR 0014).
 * У каждого пункта — позиции строки и текста, чтобы правка в виде меняла ровно свои строки.
 */
export interface OutlineNode {
  readonly text: string;
  /** Начало строки пункта; у корня-заголовка — строки заголовка. */
  readonly from: number;
  /** Текст пункта (без маркера списка, флажка и метки блока). */
  readonly textFrom: number;
  readonly textTo: number;
  /** Конец последней строки пункта вместе со вложенными. */
  readonly end: number;
  /** Отступ строки и маркер (`-`, `*`, `1.`): новые пункты пишутся так же. */
  readonly indent: string;
  readonly marker: string;
  readonly kind: 'item' | 'heading' | 'virtual';
  readonly children: readonly OutlineNode[];
}

interface MutableNode extends Omit<OutlineNode, 'children' | 'end'> {
  end: number;
  children: MutableNode[];
  depth: number;
}

const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?(.*)$/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*)$/;
const MARKER = /\s+\^[A-Za-z0-9-]{1,64}\s*$/;

function textRange(line: string, from: number, start: number) {
  const raw = line.slice(start);
  const marker = MARKER.exec(raw);
  const content = marker === null ? raw : raw.slice(0, marker.index);
  const trimmed = content.trimEnd();
  return { text: trimmed.trim(), textFrom: from + start, textTo: from + start + trimmed.length };
}

function itemNode(line: string, from: number): MutableNode | null {
  const match = ITEM.exec(line);
  if (match === null) return null;
  const indent = match[1] ?? '';
  const marker = match[2] ?? '-';
  const start = line.length - (match[4] ?? '').length;
  return {
    ...textRange(line, from, start),
    from,
    end: from + line.length,
    indent,
    marker,
    kind: 'item',
    children: [],
    depth: indent.replace(/\t/g, '  ').length,
  };
}

/** Строки блока кода между ``` или ~~~ (включая сами ограждения): в них `#` и `-` — просто текст. */
export function codeLines(): (line: string) => boolean {
  let fence: string | null = null;
  return (line) => {
    const mark = /^\s*(```|~~~)/.exec(line)?.[1] ?? null;
    const inside = fence !== null;
    if (mark !== null && (fence === null || mark === fence)) fence = inside ? null : mark;
    return inside || mark !== null;
  };
}

/** Продолжение пункта (строка с отступом) — часть пункта: переносится и удаляется вместе с ним. */
function extendItems(stack: MutableNode[], line: string, from: number): void {
  if (line.trim() === '') return;
  const depth = (/^\s*/.exec(line)?.[0] ?? '').replace(/\t/g, '  ').length;
  while (stack.length > 0 && (stack[stack.length - 1]?.depth ?? 0) >= depth) stack.pop();
  for (const item of stack) item.end = from + line.length;
}

/** Пункты списка блока деревом по отступам; строки не-пунктов пропускаются. */
function itemsOf(
  text: string,
  block: BlockRange,
): { items: MutableNode[]; heading: MutableNode | null } {
  const roots: MutableNode[] = [];
  const stack: MutableNode[] = [];
  let heading: MutableNode | null = null;
  let from = block.from;
  const isCode = codeLines();
  for (const line of text.slice(block.from, block.to).split('\n')) {
    const lineFrom = from;
    from += line.length + 1;
    const code = isCode(line);
    const headingMatch: RegExpExecArray | null =
      heading === null && roots.length === 0 && !code ? HEADING.exec(line) : null;
    if (headingMatch !== null) {
      const start: number = line.length - (headingMatch[2] ?? '').length;
      heading = {
        ...textRange(line, lineFrom, start),
        from: lineFrom,
        end: block.to,
        indent: '',
        marker: '-',
        kind: 'heading',
        children: [],
        depth: -1,
      };
      continue;
    }
    const node = code ? null : itemNode(line, lineFrom);
    if (node === null) {
      extendItems(stack, line, lineFrom);
      continue;
    }
    while (stack.length > 0 && (stack[stack.length - 1]?.depth ?? 0) >= node.depth) stack.pop();
    const parent = stack[stack.length - 1];
    if (parent === undefined) roots.push(node);
    else parent.children.push(node);
    for (const ancestor of stack) ancestor.end = node.end;
    stack.push(node);
  }
  return { items: roots, heading };
}

function freeze(node: MutableNode): OutlineNode {
  return {
    text: node.text,
    from: node.from,
    textFrom: node.textFrom,
    textTo: node.textTo,
    end: node.end,
    indent: node.indent,
    marker: node.marker,
    kind: node.kind,
    children: node.children.map(freeze),
  };
}

/**
 * Дерево блока: корень — заголовок раздела; иначе единственный пункт верхнего уровня;
 * иначе название документа (`title`) над всеми пунктами. null — в блоке нет пунктов.
 */
export function outlineTree(text: string, block: BlockRange, title: string): OutlineNode | null {
  const { items, heading } = itemsOf(text, block);
  if (heading !== null) return freeze({ ...heading, children: items });
  const [only, ...rest] = items;
  if (only === undefined) return null;
  if (rest.length === 0) return freeze(only);
  const virtual: MutableNode = {
    text: title,
    from: block.from,
    textFrom: block.from,
    textTo: block.from,
    end: block.to,
    indent: '',
    marker: only.marker,
    kind: 'virtual',
    children: items,
    depth: -1,
  };
  return freeze(virtual);
}
