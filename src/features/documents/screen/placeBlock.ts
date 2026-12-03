import type { EditorView } from '@codemirror/view';
import { ensureBlockMarker } from '../../../core';
import { t } from '../../../i18n';
import type { DocumentsSession } from '../useDocuments';

/**
 * «Блок на доску»: блок под курсором получает метку `^id` (если её ещё нет) одной правкой
 * текста, затем его карточка уходит на доску (ADR 0014).
 */
export function placeBlockAtCursor(
  view: EditorView,
  session: DocumentsSession,
  place: (blockId: string) => void,
): void {
  const marker = ensureBlockMarker(
    view.state.doc.toString(),
    view.state.selection.main.head,
    session.newBlockId(),
  );
  if (marker === null) {
    session.notify(t('documents.block.none'));
    return;
  }
  if (marker.change !== null) view.dispatch({ changes: marker.change, userEvent: 'input.block' });
  place(marker.blockId);
}
