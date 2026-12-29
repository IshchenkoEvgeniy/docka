import * as Y from 'yjs';
import { DOCUMENT_TEXT } from '../core';
import { TYPING_MERGE_MS } from './commands';
import { LOCAL_ORIGIN } from './commands/recordPatch';

/**
 * Текст документа Markdown (ADR 0014): корневой `Y.Text` в отдельном Yjs-документе.
 * Корневой тип создаётся по имени, поэтому два устройства, открывшие новый документ
 * одновременно, получат один и тот же текст.
 */
export function documentTextOf(doc: Y.Doc): Y.Text {
  return doc.getText(DOCUMENT_TEXT);
}

/**
 * История отмены текста документа: одна на все редакторы этого документа. Редактор добавляет
 * свой источник правок сам (y-codemirror.next); команды видов на доске пишут с LOCAL_ORIGIN.
 * Правки с других устройств не отменяются.
 */
export function createTextUndo(doc: Y.Doc): Y.UndoManager {
  const history = new Y.UndoManager(documentTextOf(doc), {
    trackedOrigins: new Set<unknown>([LOCAL_ORIGIN]),
    captureTimeout: TYPING_MERGE_MS,
  });
  // Команда (флажок, перенос карточки) — свой шаг, а не часть набора текста рядом по времени.
  const separate = (transaction: Y.Transaction): void => {
    if (transaction.origin === LOCAL_ORIGIN) history.stopCapturing();
  };
  doc.on('beforeTransaction', separate);
  doc.on('afterTransaction', separate);
  const destroy = history.destroy.bind(history);
  history.destroy = () => {
    doc.off('beforeTransaction', separate);
    doc.off('afterTransaction', separate);
    destroy();
  };
  return history;
}

/**
 * Точечная правка текста документа из вида на доске (флажок, ячейка таблицы): одна
 * транзакция с меткой локальной правки — один шаг отмены, запись в свой журнал.
 */
export function applyTextChange(
  text: Y.Text,
  change: { readonly from: number; readonly to: number; readonly insert: string },
): void {
  const apply = () => {
    if (change.to > change.from) text.delete(change.from, change.to - change.from);
    if (change.insert !== '') text.insert(change.from, change.insert);
  };
  if (text.doc === null) apply();
  else text.doc.transact(apply, LOCAL_ORIGIN);
}

/**
 * Несколько правок одной транзакцией (перенос карточки между колонками): правки идут по порядку,
 * каждая — в координатах текста после предыдущих. Один шаг отмены.
 */
export function applyTextChanges(
  text: Y.Text,
  changes: readonly { readonly from: number; readonly to: number; readonly insert: string }[],
): void {
  const apply = () => {
    for (const change of changes) {
      if (change.to > change.from) text.delete(change.from, change.to - change.from);
      if (change.insert !== '') text.insert(change.from, change.insert);
    }
  };
  if (text.doc === null) apply();
  else text.doc.transact(apply, LOCAL_ORIGIN);
}
