import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import type { DocumentId } from '../../../core';
import { createTextUndo, documentTextOf, type OpenProject } from '../../../data';

export type DocumentTextState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly text: Y.Text; readonly undoManager: Y.UndoManager }
  | { readonly status: 'error'; readonly error: string };

/**
 * Текст документа и его история отмены. Документ остаётся открытым в кэше проекта (как доска),
 * история — пока открыт экран.
 */
/** documentId = null — неверный id (например, из повреждённой карточки). */
export function useDocumentText(
  project: OpenProject,
  documentId: DocumentId | null,
): DocumentTextState {
  const [state, setState] = useState<DocumentTextState>({ status: 'loading' });
  useEffect(() => {
    if (documentId === null) {
      setState({ status: 'error', error: 'invalid document id' });
      return undefined;
    }
    let alive = true;
    let undoManager: Y.UndoManager | null = null;
    setState({ status: 'loading' });
    project.openText(documentId).then(
      (stored) => {
        if (!alive) return;
        undoManager = createTextUndo(stored.doc);
        setState({ status: 'ready', text: documentTextOf(stored.doc), undoManager });
      },
      (error: unknown) => {
        console.error('Документ не открылся', documentId, error);
        if (alive) setState({ status: 'error', error: String(error) });
      },
    );
    return () => {
      alive = false;
      undoManager?.destroy();
    };
  }, [project, documentId]);
  return state;
}
