import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import type { Extension, Range } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import {
  Decoration,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { linkStatus, linkSupport } from './linkSupport';
import { activeLines, collectPreview, type PreviewItem } from './previewItems';

/**
 * Декорации живого просмотра (ADR 0014). Строятся только для видимой части текста, поэтому
 * длинный документ не замедляет набор. Классы оформляются в Editor.module.css токенами.
 */

class BulletWidget extends WidgetType {
  toDOM(): HTMLElement {
    const bullet = document.createElement('span');
    bullet.className = 'cm-md-bullet';
    bullet.textContent = '•';
    return bullet;
  }
}

class RuleWidget extends WidgetType {
  toDOM(): HTMLElement {
    const rule = document.createElement('span');
    rule.className = 'cm-md-rule';
    return rule;
  }
}

class CheckboxWidget extends WidgetType {
  constructor(
    private readonly checked: boolean,
    private readonly from: number,
  ) {
    super();
  }

  override eq(other: CheckboxWidget): boolean {
    return other.checked === this.checked && other.from === this.from;
  }

  toDOM(view: EditorView): HTMLElement {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'cm-md-checkbox';
    box.checked = this.checked;
    box.addEventListener('mousedown', (event) => {
      // Иначе редактор поставит курсор в скобки и флажок сменится исходным текстом.
      event.preventDefault();
    });
    box.addEventListener('change', () => {
      view.dispatch({
        changes: { from: this.from + 1, to: this.from + 2, insert: this.checked ? ' ' : 'x' },
      });
    });
    return box;
  }

  override ignoreEvent(): boolean {
    return false;
  }
}

const hidden = Decoration.replace({});
const bullet = Decoration.replace({ widget: new BulletWidget() });
const rule = Decoration.replace({ widget: new RuleWidget() });
const tag = Decoration.mark({ class: 'cm-md-tag' });

function toDecoration(item: PreviewItem): Range<Decoration> {
  switch (item.kind) {
    case 'hide':
      return hidden.range(item.from, item.to);
    case 'line':
      return Decoration.line({ class: item.className }).range(item.from);
    case 'bullet':
      return bullet.range(item.from, item.to);
    case 'rule':
      return rule.range(item.from, item.to);
    case 'tag':
      return tag.range(item.from, item.to);
    case 'link':
      return Decoration.mark({
        class: `cm-md-wikilink cm-md-wikilink-${item.status}`,
        attributes: { 'data-link-target': item.target },
      }).range(item.from, item.to);
    case 'checkbox':
      return Decoration.replace({ widget: new CheckboxWidget(item.checked, item.from) }).range(
        item.from,
        item.to,
      );
  }
}

function buildDecorations(view: EditorView): DecorationSet {
  const active = activeLines(view.state, view.hasFocus);
  const { candidates } = view.state.facet(linkSupport);
  const status = (target: string) => linkStatus(target, candidates);
  const items = collectPreview(view.state, view.visibleRanges, active, status);
  return Decoration.set(items.map(toDecoration), true);
}

const previewPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);
    }

    update(update: ViewUpdate): void {
      const linksChanged = update.startState.facet(linkSupport) !== update.state.facet(linkSupport);
      if (
        update.docChanged ||
        update.viewportChanged ||
        update.selectionSet ||
        update.focusChanged ||
        linksChanged
      )
        this.decorations = buildDecorations(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

const markdownHighlight = HighlightStyle.define([
  { tag: tags.strong, class: 'cm-md-strong' },
  { tag: tags.emphasis, class: 'cm-md-emphasis' },
  { tag: tags.strikethrough, class: 'cm-md-strike' },
  { tag: tags.monospace, class: 'cm-md-mono' },
  { tag: tags.link, class: 'cm-md-link' },
  { tag: tags.url, class: 'cm-md-url' },
  { tag: tags.processingInstruction, class: 'cm-md-mark' },
  { tag: tags.heading, class: 'cm-md-heading' },
]);

/** Живой просмотр Markdown: оформление и скрытие разметки вне строки с курсором. */
export function livePreview(): Extension {
  return [previewPlugin, syntaxHighlighting(markdownHighlight)];
}
