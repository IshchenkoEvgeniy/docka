import { syntaxTree } from '@codemirror/language';
import { searchPanelOpen } from '@codemirror/search';
import { StateField, type EditorState, type Range } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { blockTable } from '../../../core';
import { frontmatterField } from './frontmatterHider';
import { TableWidget } from './tableWidget';

function tables(state: EditorState): DecorationSet {
  const ranges: Range<Decoration>[] = [];
  const editable = state.facet(EditorView.editable) && !state.readOnly;
  const searching = searchPanelOpen(state);
  const body = state.field(frontmatterField, false)?.bodyFrom ?? 0;
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name === 'Document') return true;
      if (node.name !== 'Table') return false;
      const from = state.doc.lineAt(node.from).from;
      const to = state.doc.lineAt(node.to).to;
      if (from < body) return false;
      // При возврате из исходника курсор в таблице остаётся на своём месте.
      if (
        !state.readOnly &&
        !searching &&
        state.selection.ranges.some((range) => range.from < to && range.to > from)
      )
        return false;
      const source = state.sliceDoc(from, to);
      const table = blockTable(source, { from: 0, to: source.length });
      if (table === null) return false;
      const selection = state.selection.main;
      const match =
        searching && !selection.empty && selection.from < to && selection.to > from
          ? { from: selection.from - from, to: selection.to - from }
          : null;
      const widget = new TableWidget(from, source, table, editable, match);
      ranges.push(Decoration.replace({ block: true, widget }).range(from, to));
      return false;
    },
  });
  return Decoration.set(ranges);
}

/** Блочные виджеты должны быть доступны CodeMirror до расчёта видимой области. */
export const tablePreview = StateField.define<DecorationSet>({
  create: tables,
  update(value, transaction) {
    if (
      transaction.docChanged ||
      transaction.selection !== undefined ||
      transaction.reconfigured ||
      searchPanelOpen(transaction.state) !== searchPanelOpen(transaction.startState) ||
      syntaxTree(transaction.state) !== syntaxTree(transaction.startState)
    )
      return tables(transaction.state);
    return value;
  },
  provide: (field) => [
    EditorView.decorations.from(field),
    EditorView.atomicRanges.of((view) => view.state.field(field)),
  ],
});
