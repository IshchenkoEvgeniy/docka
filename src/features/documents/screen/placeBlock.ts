import type { EditorView } from '@codemirror/view';
import { documentOutline, ensureBlockMarker } from '../../../core';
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

/**
 * «Разложить документ на доску»: каждый раздел верхнего уровня получает метку (по одной
 * правке на раздел, позиции перечитываются после каждой) и уходит на доску карточкой.
 */
export function spreadSections(
  view: EditorView,
  session: DocumentsSession,
  place: (blockIds: readonly string[]) => void,
): void {
  const headings = () => documentOutline(view.state.doc.toString());
  const top = Math.min(...headings().map((heading) => heading.level));
  const count = headings().filter((heading) => heading.level === top).length;
  if (count === 0) {
    session.notify(t('documents.block.noSections'));
    return;
  }
  const blockIds: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const heading = headings().filter((item) => item.level === top)[index];
    if (heading === undefined) break;
    const marker = ensureBlockMarker(view.state.doc.toString(), heading.from, session.newBlockId());
    if (marker === null) continue;
    if (marker.change !== null) view.dispatch({ changes: marker.change, userEvent: 'input.block' });
    blockIds.push(marker.blockId);
  }
  place(blockIds);
}
