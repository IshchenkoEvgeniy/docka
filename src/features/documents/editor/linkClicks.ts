import { syntaxTree } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { parseLinkBody, resolveLink } from '../../../core';
import { linkSupport } from './linkSupport';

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
function followLink(event: MouseEvent, view: EditorView): boolean {
  if (event.button !== 0 || !(event.target instanceof Element)) return false;
  const element = event.target.closest('.cm-md-wikilink');
  if (element === null) return false;
  const pos = view.posAtDOM(element);
  const line = view.state.doc.lineAt(pos).number;
  const cursorLine = view.state.doc.lineAt(view.state.selection.main.head).number;
  if (view.hasFocus && line === cursorLine && !(event.ctrlKey || event.metaKey)) return false;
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
