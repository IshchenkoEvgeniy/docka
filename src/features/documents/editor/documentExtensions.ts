import { autocompletion } from '@codemirror/autocomplete';
import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import type { Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next';
import { Hashtag, WikiLink } from '../../../core';
import type * as Y from 'yjs';
import { blockScope, type ScopeLocator } from './blockScope';
import { documentKeymap } from './documentHotkeys';
import { emptyLineHint } from './emptyLineHint';
import { frontmatterHider } from './frontmatterHider';
import { linkClicks } from './linkClicks';
import { linkCompletions } from './linkCompletions';
import { linkSupportExtension, type LinkSupport } from './linkSupport';
import { mediaInput } from './mediaInput';
import { mediaSupportExtension, type MediaSupport } from './mediaSupport';
import { livePreview } from './livePreview';
import { slashCompletions } from './slashMenu';
import { tagCompletions } from './tagCompletions';

/** Базовая тема CodeMirror задаёт подсказкам моноширинный шрифт — её правило сильнее CSS-модуля. */
const tooltipTheme = EditorView.theme({
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--font-family)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
    display: 'flex',
    alignItems: 'center',
    minHeight: 'var(--touch-target)',
    padding: '0 var(--space-3)',
  },
});

export interface DocumentEditorOptions {
  /** Текст документа Markdown — источник правды (ADR 0014). */
  readonly text: Y.Text;
  /** История отмены документа: одна на все редакторы этого текста. */
  readonly undoManager: Y.UndoManager;
  /** Правка одного блока (карточка на доске); не задан — весь документ. */
  readonly scope?: ScopeLocator | undefined;
  /** Цели ссылок и переход по ним; меняются через linkCompartment без пересоздания редактора. */
  readonly links?: LinkSupport | undefined;
  /** Картинки, файлы и вставки других документов. */
  readonly media?: MediaSupport | undefined;
  /** Подсказка в пустой строке (экран документа); не задана — без подсказки (карточки). */
  readonly hint?: string | undefined;
}

/**
 * Набор расширений редактора документа: разметка Markdown с таблицами и задачами (GFM),
 * привязка к Yjs, отмена через историю документа, живой просмотр, горячие клавиши и меню «/».
 */
export function documentExtensions(options: DocumentEditorOptions): Extension[] {
  return [
    markdown({ base: markdownLanguage, extensions: [WikiLink, Hashtag] }),
    linkSupportExtension(options.links),
    mediaSupportExtension(options.media),
    linkClicks,
    mediaInput,
    // Других участников в реальном времени нет — курсоры чужих устройств не показываются.
    yCollab(options.text, null, { undoManager: options.undoManager }),
    keymap.of([...documentKeymap(), ...yUndoManagerKeymap, indentWithTab, ...defaultKeymap]),
    autocompletion({ override: [slashCompletions, linkCompletions, tagCompletions], icons: false }),
    tooltipTheme,
    EditorView.lineWrapping,
    livePreview(),
    frontmatterHider(),
    options.hint === undefined ? [] : emptyLineHint(options.hint),
    options.scope === undefined ? [] : blockScope(options.scope).extension,
  ];
}
