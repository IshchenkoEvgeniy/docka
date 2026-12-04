import {
  EditorSelection,
  EditorState,
  StateField,
  type Extension,
  type Text,
} from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { frontmatterRange, isFrontmatterOpening, type FrontmatterRange } from '../../../core';

/**
 * Блок свойств в начале документа скрыт: его правят в панели свойств, как в Obsidian
 * (ADR 0014). Курсор в него не попадает — иначе набор в начале текста сломал бы блок.
 */

/** Блок свойств короткий: хватает начала текста, весь текст читается, только если не хватило. */
const HEAD = 20_000;

function rangeOf(doc: Text): FrontmatterRange | null {
  if (doc.lines === 1 || !isFrontmatterOpening(doc.line(1).text)) return null;
  const headEnd = doc.length > HEAD ? Math.min(doc.lineAt(HEAD).to + 1, doc.length) : doc.length;
  const head = doc.sliceString(0, headEnd);
  return frontmatterRange(head) ?? (headEnd < doc.length ? frontmatterRange(doc.toString()) : null);
}

const hide = Decoration.replace({ block: true });

function decorations(range: FrontmatterRange | null): DecorationSet {
  return Decoration.set(range === null ? [] : [hide.range(0, range.to)]);
}

export const frontmatterField = StateField.define<FrontmatterRange | null>({
  create: (state) => rangeOf(state.doc),
  update: (value, transaction) => (transaction.docChanged ? rangeOf(transaction.newDoc) : value),
});

const hiddenField = StateField.define<DecorationSet>({
  create: (state) => decorations(state.field(frontmatterField)),
  update: (value, transaction) =>
    transaction.docChanged ? decorations(transaction.state.field(frontmatterField)) : value,
  provide: (self) => [
    EditorView.decorations.from(self),
    EditorView.atomicRanges.of((view) => view.state.field(self)),
  ],
});

/** Выделение внутри скрытого блока переносится в начало текста после него. */
const keepSelectionOut = EditorState.transactionFilter.of((transaction) => {
  if (transaction.selection === undefined) return transaction;
  const range = transaction.state.field(frontmatterField);
  if (range === null) return transaction;
  const body = Math.min(range.bodyFrom, transaction.newDoc.length);
  const inside = transaction.selection.ranges.some(
    (selection) => selection.head < body && selection.head <= range.to,
  );
  if (!inside) return transaction;
  return [transaction, { selection: EditorSelection.cursor(body), sequential: true }];
});

export function frontmatterHider(): Extension {
  return [frontmatterField, hiddenField, keepSelectionOut];
}
