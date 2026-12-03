import { syntaxTree } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { parseLinkBody, resolveLink } from '../../../core';
import { linkSupport } from './linkSupport';
import { mediaSupport } from './mediaSupport';

/** Ссылка `[[…]]` вокруг позиции текста или null. */
function linkAt(view: EditorView, pos: number): { from: number; to: number } | null {
  for (let node = syntaxTree(view.state).resolveInner(pos, 1); ;) {
    if (node.name === 'WikiLink') return { from: node.from, to: node.to };
    const parent = node.parent;
    if (parent === null) return null;
    node = parent;
  }
}

/**
 * Нажатие на оформленную ссылку переходит к цели. На строке с курсором ссылка — обычный текст
 * для правки; переход там — с Ctrl (Cmd).
 */
/** Правка на строке с курсором важнее перехода: там переход — только с Ctrl (Cmd). */
function editingHere(event: MouseEvent, view: EditorView, element: Element): boolean {
  const line = view.state.doc.lineAt(view.posAtDOM(element)).number;
  const cursorLine = view.state.doc.lineAt(view.state.selection.main.head).number;
  return view.hasFocus && line === cursorLine && !(event.ctrlKey || event.metaKey);
}

/** Нажатие на ссылку на файл из assets/ открывает его системной программой. */
function openFile(event: MouseEvent, view: EditorView, target: Element): boolean {
  const element = target.closest('.cm-md-file');
  const asset = element?.getAttribute('data-asset') ?? null;
  if (element === null || asset === null || editingHere(event, view, element)) return false;
  event.preventDefault();
  view.state.facet(mediaSupport).openAsset(asset);
  return true;
}

function followLink(event: MouseEvent, view: EditorView): boolean {
  if (event.button !== 0 || !(event.target instanceof Element)) return false;
  if (openFile(event, view, event.target)) return true;
  const element = event.target.closest('.cm-md-wikilink');
  if (element === null || editingHere(event, view, element)) return false;
  const pos = view.posAtDOM(element);
  const link = linkAt(view, pos);
  if (link === null) return false;
  const source = view.state.sliceDoc(link.from, link.to);
  const body = parseLinkBody(source.replace(/^!?\[\[/, '').replace(/\]\]$/, ''));
  const { candidates, follow } = view.state.facet(linkSupport);
  event.preventDefault();
  follow({
    target: body.target,
    heading: body.heading,
    block: body.block,
    resolution: body.target === '' ? { status: 'missing' } : resolveLink(body.target, candidates),
    from: link.from,
    to: link.to,
    at: { x: event.clientX, y: event.clientY },
  });
  return true;
}

export const linkClicks = EditorView.domEventHandlers({ mousedown: followLink });
