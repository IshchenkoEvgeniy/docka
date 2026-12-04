import type { EditorState, Extension } from '@codemirror/state';
import {
  Decoration,
  ViewPlugin,
  type DecorationSet,
  type EditorView,
  type ViewUpdate,
} from '@codemirror/view';
import { bodyStart } from '../../../core';

/**
 * Подсказка в пустой строке, как в Notion и Craft: «нажмите / — команды». Видна в пустой строке
 * с курсором, а в пустом документе — и без фокуса, чтобы пустой лист не выглядел сломанным.
 */

/** Блок свойств короткий: начала текста хватает, чтобы найти начало текста после него. */
const HEAD = 20_000;
/** Текст длиннее — точно не пустой, пробелы в нём не проверяются. */
const BLANK_LIMIT = 1_000;

/** Начало строки, где показать подсказку, или null. Не читает весь текст на каждое движение. */
export function hintLineStart(state: EditorState, focused: boolean): number | null {
  const { doc } = state;
  const body = Math.min(bodyStart(doc.sliceString(0, Math.min(doc.length, HEAD))), doc.length);
  const selection = state.selection.main;
  if (focused && selection.empty) {
    const line = doc.lineAt(selection.head);
    if (line.length === 0 && line.from >= body) return line.from;
  }
  const blank = doc.length - body < BLANK_LIMIT && doc.sliceString(body).trim() === '';
  return blank ? doc.lineAt(body).from : null;
}

function decorate(view: EditorView, hint: string): DecorationSet {
  if (view.state.readOnly) return Decoration.none;
  const at = hintLineStart(view.state, view.hasFocus);
  if (at === null) return Decoration.none;
  const line = Decoration.line({ class: 'cm-md-hint', attributes: { 'data-hint': hint } });
  return Decoration.set([line.range(at)]);
}

export function emptyLineHint(hint: string): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = decorate(view, hint);
      }
      update(update: ViewUpdate) {
        if (
          update.docChanged ||
          update.selectionSet ||
          update.focusChanged ||
          update.state.readOnly !== update.startState.readOnly
        )
          this.decorations = decorate(update.view, hint);
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}
