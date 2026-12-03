import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import type { Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next';
import type * as Y from 'yjs';
import { blockScope, type ScopeLocator } from './blockScope';
import { livePreview } from './livePreview';

export interface DocumentEditorOptions {
  /** Текст документа Markdown — источник правды (ADR 0014). */
  readonly text: Y.Text;
  /** История отмены документа: одна на все редакторы этого текста. */
  readonly undoManager: Y.UndoManager;
  /** Правка одного блока (карточка на доске); не задан — весь документ. */
  readonly scope?: ScopeLocator | undefined;
}

/**
 * Набор расширений редактора документа: разметка Markdown с таблицами и задачами (GFM),
 * привязка к Yjs, отмена через историю документа, живой просмотр.
 */
export function documentExtensions(options: DocumentEditorOptions): Extension[] {
  return [
    markdown({ base: markdownLanguage }),
    // Других участников в реальном времени нет — курсоры чужих устройств не показываются.
    yCollab(options.text, null, { undoManager: options.undoManager }),
    keymap.of([...yUndoManagerKeymap, indentWithTab, ...defaultKeymap]),
    EditorView.lineWrapping,
    livePreview(),
    options.scope === undefined ? [] : blockScope(options.scope).extension,
  ];
}
