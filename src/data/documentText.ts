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
  return new Y.UndoManager(documentTextOf(doc), {
    trackedOrigins: new Set<unknown>([LOCAL_ORIGIN]),
    captureTimeout: TYPING_MERGE_MS,
  });
}
