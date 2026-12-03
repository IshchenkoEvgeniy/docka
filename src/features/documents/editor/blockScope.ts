import {
  Annotation,
  EditorState,
  StateField,
  type Extension,
  type Text,
  type Transaction,
} from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { ySyncAnnotation } from 'y-codemirror.next';

/**
 * Правка одного блока документа (карточка на доске, ADR 0014): редактор привязан ко всему
 * тексту, но показывает и меняет только строки блока. Границы блока ищет `locate` после каждой
 * правки — по метке `^id`, поэтому они переживают правки других устройств.
 */

export interface ScopeRange {
  /** Начало первой строки блока. */
  readonly from: number;
  /** Конец последней строки блока. */
  readonly to: number;
}

/** Ищет блок в тексте; `null` — блок удалён, правка запрещена. */
export type ScopeLocator = (doc: Text) => ScopeRange | null;

/** Правка вне блока, которую нельзя отбросить: команды вида на доске. */
export const scopeBypass = Annotation.define<boolean>();

export interface BlockScope {
  readonly extension: Extension;
  /** Текущие границы блока; `null` — блок удалён. */
  readonly field: StateField<ScopeRange | null>;
}

/** Растягивает найденные границы до целых строк. */
function wholeLines(doc: Text, range: ScopeRange | null): ScopeRange | null {
  if (range === null) return null;
  const from = Math.max(0, Math.min(range.from, doc.length));
  const to = Math.max(from, Math.min(range.to, doc.length));
  return { from: doc.lineAt(from).from, to: doc.lineAt(to).to };
}

function trusted(transaction: Transaction): boolean {
  return (
    transaction.annotation(ySyncAnnotation) !== undefined ||
    transaction.annotation(scopeBypass) === true
  );
}

const hide = Decoration.replace({ block: true });

function hiddenRanges(doc: Text, scope: ScopeRange | null): DecorationSet {
  if (scope === null) return Decoration.set(doc.length > 0 ? [hide.range(0, doc.length)] : []);
  const ranges = [];
  // Перевод строки перед блоком и после него прячется вместе с чужими строками.
  if (scope.from > 0) ranges.push(hide.range(0, scope.from - 1));
  if (scope.to < doc.length) ranges.push(hide.range(scope.to + 1, doc.length));
  return Decoration.set(ranges);
}

/**
 * Участки, правки в которых отбрасываются: всё до блока и после него вместе с переводами строк.
 * Вставка ровно на краю участка проходит, поэтому края — начало и конец самого блока.
 */
function outside(scope: ScopeRange, length: number): number[] {
  const ranges: number[] = [];
  if (scope.from > 0) ranges.push(0, scope.from);
  if (scope.to < length) ranges.push(scope.to, length);
  return ranges;
}

/** Вставка в самое начало или конец документа за пределами блока: участки её не ловят. */
function touchesEdge(transaction: Transaction, scope: ScopeRange): boolean {
  const length = transaction.startState.doc.length;
  let touches = false;
  transaction.changes.iterChangedRanges((fromA, toA) => {
    if ((scope.from > 0 && toA === 0) || (scope.to < length && fromA === length)) touches = true;
  });
  return touches;
}

/** Ограничивает редактор блоком текста. */
export function blockScope(locate: ScopeLocator): BlockScope {
  const field = StateField.define<ScopeRange | null>({
    create: (state) => wholeLines(state.doc, locate(state.doc)),
    update: (value, transaction) =>
      transaction.docChanged ? wholeLines(transaction.newDoc, locate(transaction.newDoc)) : value,
  });
  const hidden = StateField.define<DecorationSet>({
    create: (state) => hiddenRanges(state.doc, state.field(field)),
    update: (value, transaction) =>
      transaction.docChanged
        ? hiddenRanges(transaction.newDoc, transaction.state.field(field))
        : value,
    provide: (self) => [
      EditorView.decorations.from(self),
      EditorView.atomicRanges.of((view) => view.state.field(self)),
    ],
  });
  const filter = EditorState.changeFilter.of((transaction) => {
    if (trusted(transaction)) return true;
    const scope = transaction.startState.field(field);
    if (scope === null || touchesEdge(transaction, scope)) return false;
    return outside(scope, transaction.startState.doc.length);
  });
  return { extension: [field, hidden, filter], field };
}
