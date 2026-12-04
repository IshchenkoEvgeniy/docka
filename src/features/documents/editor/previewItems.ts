import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { SyntaxNode, SyntaxNodeRef } from '@lezer/common';
import type { LinkStatus } from './linkSupport';
import { assetFromUrl } from './mediaSupport';
import { wikiLinkItems } from './previewLinks';
import type { PreviewItem, PreviewRange } from './previewTypes';

export type { PreviewItem, PreviewRange } from './previewTypes';

/**
 * Живой просмотр, как в Obsidian (ADR 0014): что спрятать, чем заменить и как оформить строку.
 * Чистая функция над состоянием редактора — проверяется тестами без DOM; декорации из неё
 * строит `livePreview.ts`.
 */

/** Метки, которые прячутся на строках без курсора. */
const INLINE_MARKS = new Set(['EmphasisMark', 'CodeMark', 'StrikethroughMark']);
const HEADING = /^ATXHeading([1-6])$/;
const BULLET = /^[-*+]$/;

interface Collector {
  readonly state: EditorState;
  readonly active: ReadonlySet<number>;
  readonly items: PreviewItem[];
  readonly noteMarkers: Set<number>;
  readonly status: (target: string) => LinkStatus;
}

const lineOf = (c: Collector, pos: number) => c.state.doc.lineAt(pos);
const isActive = (c: Collector, pos: number) => c.active.has(lineOf(c, pos).number);

/** Строки, на которых стоит курсор или выделение: там разметка видна. */
export function activeLines(state: EditorState, focused: boolean): Set<number> {
  const lines = new Set<number>();
  if (!focused) return lines;
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number;
    const last = state.doc.lineAt(range.to).number;
    for (let line = first; line <= last; line += 1) lines.add(line);
  }
  return lines;
}

/** Класс на каждую строку блока: цитата, код, таблица. */
function markLines(c: Collector, node: SyntaxNodeRef, className: string): void {
  const first = lineOf(c, node.from).number;
  const last = lineOf(c, Math.max(node.from, node.to - 1)).number;
  for (let number = first; number <= last; number += 1)
    c.items.push({ kind: 'line', from: c.state.doc.line(number).from, className });
}

/** Метка блока («#», «>») прячется вместе с пробелом после неё. */
function blockMark(c: Collector, node: SyntaxNodeRef): void {
  if (isActive(c, node.from)) return;
  const line = lineOf(c, node.from);
  const space = node.to < line.to && c.state.doc.sliceString(node.to, node.to + 1) === ' ';
  c.items.push({ kind: 'hide', from: node.from, to: space ? node.to + 1 : node.to });
}

function listMark(c: Collector, node: SyntaxNodeRef): void {
  const mark = c.state.doc.sliceString(node.from, node.to);
  if (!BULLET.test(mark) || isActive(c, node.from)) return;
  // У задачи маркер списка прячется вместе с пробелом (вместо него — флажок), у пункта — точка.
  if (node.node.nextSibling?.name === 'Task') {
    const to = Math.min(node.to + 1, lineOf(c, node.from).to);
    c.items.push({ kind: 'hide', from: node.from, to });
    return;
  }
  c.items.push({ kind: 'bullet', from: node.from, to: node.to });
}

/** Флажок вместо `[ ]`, пока курсор не стоит внутри скобок. */
function taskMarker(c: Collector, node: SyntaxNodeRef): void {
  const focused = c.active.size > 0;
  const touched =
    focused &&
    c.state.selection.ranges.some((range) => range.from <= node.to && range.to >= node.from);
  if (touched) return;
  const checked = /x/i.test(c.state.doc.sliceString(node.from, node.to));
  c.items.push({ kind: 'checkbox', from: node.from, to: node.to, checked });
}

/** В ссылке `[текст](адрес)` остаётся только текст. */
function link(c: Collector, node: SyntaxNodeRef): void {
  if (isActive(c, node.from)) return;
  const marks = node.node.getChildren('LinkMark');
  const open = marks[0];
  const close = marks[1];
  if (open === undefined || close === undefined) return;
  c.items.push({ kind: 'hide', from: open.from, to: open.to });
  c.items.push({ kind: 'hide', from: close.from, to: node.to });
  const url = node.node.getChild('URL');
  const asset = url === null ? null : assetFromUrl(c.state.doc.sliceString(url.from, url.to));
  if (asset !== null) c.items.push({ kind: 'file', from: open.to, to: close.from, asset });
}

/** Картинка `![подпись](assets/…)` вне строки с курсором — сама картинка. */
function image(c: Collector, node: SyntaxNodeRef): void {
  if (isActive(c, node.from)) return;
  const marks = node.node.getChildren('LinkMark');
  const url = node.node.getChild('URL');
  const open = marks[0];
  const close = marks[1];
  if (open === undefined || close === undefined) return;
  const alt = c.state.doc.sliceString(open.to, close.from);
  const asset = url === null ? null : assetFromUrl(c.state.doc.sliceString(url.from, url.to));
  c.items.push({ kind: 'image', from: node.from, to: node.to, asset, alt });
}

/** Обработан ли узел: заходить внутрь (enter), не заходить (skip) или не этот вид узла (null). */
type Visited = 'enter' | 'skip' | null;

function quote(c: Collector, node: SyntaxNodeRef): void {
  const line = lineOf(c, node.from);
  const note = /^>[ \t]*(\[!note\])(?=\s|$)/i.exec(c.state.doc.sliceString(node.from, line.to));
  markLines(c, node, note === null ? 'cm-md-quote' : 'cm-md-callout');
  if (note?.[1] === undefined) return;
  const to = node.from + note[0].length;
  const from = to - note[1].length;
  c.noteMarkers.add(from);
  if (!isActive(c, from)) c.items.push({ kind: 'note', from, to });
}

/** Блоки: цитата, код, таблица, разделитель. */
function visitBlock(c: Collector, node: SyntaxNodeRef): Visited {
  switch (node.name) {
    case 'Blockquote':
      quote(c, node);
      return 'enter';
    case 'FencedCode':
      for (const marker of node.node.getChildren('CodeMark')) blockMark(c, marker);
      markLines(c, node, 'cm-md-code');
      return 'skip';
    case 'CodeBlock':
      markLines(c, node, 'cm-md-code');
      // Внутри блока кода разметка не разбирается: метки не прячем.
      return 'skip';
    case 'Table':
      markLines(c, node, 'cm-md-table');
      return 'skip';
    case 'HorizontalRule':
      if (!isActive(c, node.from)) c.items.push({ kind: 'rule', from: node.from, to: node.to });
      return 'enter';
    default:
      return null;
  }
}

/** Ссылки и теги: их содержимое не разбирается дальше. */
function visitLink(c: Collector, node: SyntaxNodeRef): Visited {
  switch (node.name) {
    case 'Link':
      if (c.noteMarkers.has(node.from)) return 'skip';
      link(c, node);
      return 'enter';
    case 'Image':
      image(c, node);
      return 'skip';
    case 'Hashtag':
      c.items.push({ kind: 'tag', from: node.from, to: node.to });
      return 'skip';
    case 'WikiLink': {
      const source = (from: number, to: number) => c.state.doc.sliceString(from, to);
      c.items.push(...wikiLinkItems(source, node, isActive(c, node.from), c.status));
      return 'skip';
    }
    default:
      return null;
  }
}

function visit(c: Collector, node: SyntaxNodeRef): boolean | undefined {
  const heading = HEADING.exec(node.name);
  if (heading !== null) {
    c.items.push({ kind: 'line', from: node.from, className: `cm-md-h${heading[1] ?? '1'}` });
    return undefined;
  }
  const handled = visitBlock(c, node) ?? visitLink(c, node);
  if (handled !== null) return handled === 'skip' ? false : undefined;
  if (node.name === 'HeaderMark' || node.name === 'QuoteMark') blockMark(c, node);
  else if (node.name === 'ListMark') listMark(c, node);
  else if (node.name === 'TaskMarker') taskMarker(c, node);
  else if (INLINE_MARKS.has(node.name) && !isActive(c, node.from))
    c.items.push({ kind: 'hide', from: node.from, to: node.to });
  return undefined;
}

const BLOCK_MARKER = /(^|\s)\^[A-Za-z0-9-]{1,64}\s*$/;
const CODE = new Set(['FencedCode', 'CodeBlock']);

/** Метки блоков `^id` — служебные: на строках без курсора спрятаны (ADR 0014). */
function blockMarkers(c: Collector, range: PreviewRange): void {
  const { doc } = c.state;
  const tree = syntaxTree(c.state);
  for (
    let number = doc.lineAt(range.from).number;
    number <= doc.lineAt(range.to).number;
    number += 1
  ) {
    const line = doc.line(number);
    const match = BLOCK_MARKER.exec(line.text);
    if (match === null || c.active.has(number)) continue;
    let inCode = false;
    for (
      let node: SyntaxNode | null = tree.resolveInner(line.from, 1);
      node !== null;
      node = node.parent
    )
      if (CODE.has(node.name)) inCode = true;
    if (!inCode) c.items.push({ kind: 'hide', from: line.from + match.index, to: line.to });
  }
}

/** Элементы просмотра для видимых участков текста. */
export function collectPreview(
  state: EditorState,
  ranges: readonly PreviewRange[],
  active: ReadonlySet<number>,
  status: (target: string) => LinkStatus = () => 'found',
): PreviewItem[] {
  const collector: Collector = { state, active, items: [], noteMarkers: new Set(), status };
  const tree = syntaxTree(state);
  for (const range of ranges) {
    tree.iterate({ from: range.from, to: range.to, enter: (node) => visit(collector, node) });
    blockMarkers(collector, range);
  }
  return collector.items;
}
