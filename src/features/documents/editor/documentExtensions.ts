import { autocompletion } from '@codemirror/autocomplete';
import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { Compartment, Prec, type Extension } from '@codemirror/state';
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
import { slashCompletions, slashOption } from './slashMenu';
import { tablePreview } from './tablePreview';
import { tableUndo } from './tableWidget';
import { tagCompletions } from './tagCompletions';

/** Базовая тема CodeMirror задаёт подсказкам моноширинный шрифт — её правило сильнее CSS-модуля. */
const tooltipTheme = EditorView.theme({
  '.cm-tooltip.cm-tooltip-autocomplete > ul': {
    fontFamily: 'var(--font-family)',
    maxHeight: 'min(352px, 55vh)',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
    display: 'flex',
    alignItems: 'center',
    minHeight: 'var(--document-command-height, var(--touch-target))',
    padding: '0 var(--space-3)',
  },
});

const editableUndoKeys = yUndoManagerKeymap.map((binding) => ({
  ...binding,
  run: (view: EditorView) => view.state.readOnly || (binding.run?.(view) ?? false),
}));

// На Android системная отмена может прийти событием beforeinput, минуя раскладку клавиш.
const protectReadOnlyHistory = Prec.highest(
  EditorView.domEventHandlers({
    beforeinput(event, view) {
      if (
        !view.state.readOnly ||
        (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo')
      )
        return false;
      event.preventDefault();
      return true;
    },
  }),
);

export const previewCompartment = new Compartment();

export function previewExtensions(hint?: string, showTables = true): Extension {
  return [
    livePreview(),
    frontmatterHider(),
    showTables ? tablePreview : [],
    hint === undefined ? [] : emptyLineHint(hint),
  ];
}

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
  /** Исходный Markdown, включая frontmatter. Доступен на экране документа. */
  readonly source?: boolean | undefined;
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
    protectReadOnlyHistory,
    tableUndo.of(options.undoManager),
    keymap.of([...documentKeymap(), ...editableUndoKeys, indentWithTab, ...defaultKeymap]),
    autocompletion({
      override: [slashCompletions, linkCompletions, tagCompletions],
      icons: false,
      addToOptions: [
        { position: 15, render: (option) => slashOption(option, 'icon') },
        { position: 90, render: (option) => slashOption(option, 'hint') },
      ],
    }),
    tooltipTheme,
    EditorView.lineWrapping,
    previewCompartment.of(
      options.source === true ? [] : previewExtensions(options.hint, options.scope === undefined),
    ),
    options.scope === undefined ? [] : blockScope(options.scope).extension,
  ];
}
