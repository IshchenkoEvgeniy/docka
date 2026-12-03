import { definitionFor, DOCUMENT_ELEMENT_TYPE, type DocumentView } from '../../../elements';
import type { BoardFeed, ClipboardPayload } from '../../board';

/** Карточки документов, отправленные на открытую доску из библиотеки («На доску»). */
export interface DocumentPlacements {
  readonly place: (documentId: string, blockId?: string | null, view?: DocumentView) => void;
  readonly feed: BoardFeed<ClipboardPayload>;
}

function payload(documentId: string, blockId: string | null, view: DocumentView): ClipboardPayload {
  const { width, height } = definitionFor(DOCUMENT_ELEMENT_TYPE).defaultSize;
  return {
    app: 'doska',
    kind: 'elements',
    version: 1,
    elements: [
      {
        type: DOCUMENT_ELEMENT_TYPE,
        x: 0,
        y: 0,
        width,
        height,
        color: 'default',
        tagIds: [],
        data: { documentId, blockId, view },
      },
    ],
  };
}

export function createDocumentPlacements(): DocumentPlacements {
  let pending: ClipboardPayload[] = [];
  const listeners = new Set<() => void>();
  return {
    place: (documentId, blockId = null, view = 'text') => {
      pending = [...pending, payload(documentId, blockId, view)];
      listeners.forEach((listener) => {
        listener();
      });
    },
    feed: {
      take: () => {
        const taken = pending;
        pending = [];
        return taken;
      },
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
  };
}
