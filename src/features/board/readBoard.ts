import type * as Y from 'yjs';
import { createBoardConnectionsStore, createBoardElementsStore, textOf } from '../../data';
import type { BoardContent } from '../export';
import { createMindMapView } from './mindMapView';

/** Снимок доски для экспорта: как на холсте — без веток, скрытых сворачиванием майнд-карты. */
export function readBoardContent(doc: Y.Doc): Omit<BoardContent, 'release'> {
  const { visible } = createMindMapView(createBoardElementsStore(doc));
  const connections = createBoardConnectionsStore(doc);
  try {
    return {
      elements: visible.getSnapshot(),
      connections: connections.getSnapshot(),
      textOf: (elementId) => textOf(doc, elementId),
    };
  } finally {
    visible.destroy();
    connections.destroy();
  }
}
