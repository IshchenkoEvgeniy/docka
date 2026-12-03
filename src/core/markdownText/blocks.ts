import type { SyntaxNode } from '@lezer/common';
import { documentOutline } from './outline';
import { parseMarkdown } from './parse';
import type { TextChange } from './frontmatter';

/**
 * Блок документа для карточки на доске (ADR 0014): раздел (от заголовка), список, таблица,
 * цитата, блок кода или абзац. Блок помечается меткой Obsidian `^id`: в конце строки блока
 * или отдельной строкой сразу после него (так у таблиц и кода, где метка в строке ломает
 * разметку).
 */
export interface BlockRange {
  /** Начало первой строки блока. */
  readonly from: number;
  /** Конец последней строки блока (метка отдельной строкой сюда не входит). */
  readonly to: number;
}

const MARKER = /(^|\s)\^([A-Za-z0-9-]{1,64})\s*$/;
/** Блоки, в первую строку которых метку не дописать: она пойдёт отдельной строкой. */
const STANDALONE = new Set(['Table', 'FencedCode', 'CodeBlock', 'HTMLBlock']);
const HEADING = /^(ATX|Setext)Heading([1-6])$/;

function topLevelAt(text: string, pos: number): SyntaxNode | null {
  let node: SyntaxNode | null = parseMarkdown(text).topNode.childAfter(pos);
  const before = parseMarkdown(text).topNode.childBefore(pos);
  if (before !== null && before.to >= pos) node = before;
  if (node === null || node.from > pos) return null;
  return node;
}

function sectionEnd(text: string, from: number): number {
  const outline = documentOutline(text);
  const index = outline.findIndex((heading) => heading.from === from);
  const start = outline[index];
  if (start === undefined) return text.length;
  const next = outline.slice(index + 1).find((heading) => heading.level <= start.level);
  return next === undefined ? text.length : text.lastIndexOf('\n', next.from - 1);
}

/** Блок, в котором стоит позиция; заголовок — вместе со своим разделом. */
export function blockAt(text: string, pos: number): BlockRange | null {
  const node = topLevelAt(text, pos);
  if (node === null) return null;
  if (HEADING.test(node.name))
    return { from: node.from, to: Math.max(node.to, sectionEnd(text, node.from)) };
  return withoutTrailingMarker(text, { from: node.from, to: node.to });
}

const STANDALONE_MARKER = /^\^[A-Za-z0-9-]{1,64}\s*$/;

/**
 * Строка-метка в конце блока к нему не относится: таблица GFM и абзац забирают следующую
 * строку себе, но в карточке метку не показывают и не дают стереть.
 */
function withoutTrailingMarker(text: string, range: BlockRange): BlockRange {
  const lastStart = text.lastIndexOf('\n', range.to - 1) + 1;
  if (lastStart <= range.from || !STANDALONE_MARKER.test(text.slice(lastStart, range.to)))
    return range;
  return { from: range.from, to: lastStart - 1 };
}

interface Line {
  readonly from: number;
  readonly text: string;
}

function lines(text: string): Line[] {
  const result: Line[] = [];
  let from = 0;
  for (const line of text.split('\n')) {
    result.push({ from, text: line });
    from += line.length + 1;
  }
  return result;
}

/** Строка с меткой `^id` и её вид: в строке с текстом или отдельно. */
function markerLine(text: string, blockId: string): { line: Line; standalone: boolean } | null {
  for (const line of lines(text)) {
    const match = MARKER.exec(line.text);
    if (match?.[2] === blockId) return { line, standalone: line.text.trim() === `^${blockId}` };
  }
  return null;
}

/** Блок с меткой `^id`; null — метки нет (блок удалён) или она внутри кода. */
export function findBlock(text: string, blockId: string): BlockRange | null {
  const found = markerLine(text, blockId);
  if (found === null) return null;
  const block = blockAt(text, found.line.from);
  if (!found.standalone || (block !== null && block.from < found.line.from)) return block;
  // Метка отдельной строкой после пустой строки — блок перед ней.
  return found.line.from < 2 ? null : blockAt(text, found.line.from - 2);
}

/** Метка блока, если она уже есть (в его строках или отдельной строкой сразу после). */
export function blockIdIn(text: string, block: BlockRange): string | null {
  const after = text.indexOf('\n', block.to);
  const end =
    after < 0
      ? block.to
      : !text.includes('\n', after + 1)
        ? text.length
        : text.indexOf('\n', after + 1);
  for (const line of lines(text.slice(block.from, end))) {
    const match = MARKER.exec(line.text);
    if (match?.[2] !== undefined && findBlock(text, match[2])?.from === block.from) return match[2];
  }
  return null;
}

/**
 * Метка для блока под позицией: существующая или новая (`newId`) с правкой текста,
 * которая её ставит. null — в этом месте нет блока.
 */
export function ensureBlockMarker(
  text: string,
  pos: number,
  newId: string,
): { readonly blockId: string; readonly change: TextChange | null } | null {
  const block = blockAt(text, pos);
  if (block === null) return null;
  const existing = blockIdIn(text, block);
  if (existing !== null) return { blockId: existing, change: null };
  const node = topLevelAt(text, block.from);
  if (node !== null && STANDALONE.has(node.name))
    return { blockId: newId, change: { from: block.to, to: block.to, insert: `\n^${newId}` } };
  const firstLineEnd = text.indexOf('\n', block.from);
  const at = firstLineEnd < 0 || firstLineEnd > block.to ? block.to : firstLineEnd;
  return { blockId: newId, change: { from: at, to: at, insert: ` ^${newId}` } };
}

/** Метка блока из нового id: только латиница, цифры и дефис, восемь знаков. */
export function blockIdFrom(raw: string): string {
  return raw.replace(/[^A-Za-z0-9-]/g, 'x').slice(0, 8);
}
