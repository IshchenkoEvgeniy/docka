import { definitionFor, DOCUMENT_ELEMENT_TYPE, type DocumentView } from '../../../elements';
import type { BoardFeed, ClipboardPayload } from '../../board';

/** Карточки документов, отправленные на открытую доску из библиотеки («На доску»). */
export interface DocumentPlacements {
  readonly place: (documentId: string, blockId?: string | null, view?: DocumentView) => void;
  /** Блоки документа сеткой одной пачкой («Разложить документ на доску»). */
  readonly placeGrid: (documentId: string, blockIds: readonly string[]) => void;
  readonly feed: BoardFeed<ClipboardPayload>;
}

const GRID_COLUMNS = 3;
const GRID_GAP = 32;

interface Card {
  readonly blockId: string | null;
  readonly view: DocumentView;
}

/** Карточки документа: одна — как есть, несколько — сеткой по три в ряд. */
function payload(documentId: string, cards: readonly Card[]): ClipboardPayload {
  const { width, height } = definitionFor(DOCUMENT_ELEMENT_TYPE).defaultSize;
  return {
    app: 'doska',
    kind: 'elements',
    version: 1,
    elements: cards.map((card, index) => ({
      type: DOCUMENT_ELEMENT_TYPE,
      x: (index % GRID_COLUMNS) * (width + GRID_GAP),
      y: Math.floor(index / GRID_COLUMNS) * (height + GRID_GAP),
      width,
      height,
      color: 'default',
      tagIds: [],
      data: { documentId, blockId: card.blockId, view: card.view },
    })),
  };
}

export function createDocumentPlacements(): DocumentPlacements {
  let pending: ClipboardPayload[] = [];
  const listeners = new Set<() => void>();
  const push = (next: ClipboardPayload) => {
    pending = [...pending, next];
    listeners.forEach((listener) => {
      listener();
    });
  };
  return {
    place: (documentId, blockId = null, view = 'text') => {
      push(payload(documentId, [{ blockId, view }]));
    },
    placeGrid: (documentId, blockIds) => {
      push(
        payload(
          documentId,
          blockIds.map((blockId) => ({ blockId, view: 'text' as const })),
        ),
      );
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
