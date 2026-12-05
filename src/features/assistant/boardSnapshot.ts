import type { Board, BoardElement, BoardId, Connection, RichNode } from '../../core';
import {
  fragmentToRich,
  readBoards,
  readConnections,
  readElements,
  textOf,
  type OpenProject,
  type StoredDocument,
} from '../../data';
import { definitionFor } from '../../elements';

/** Доска глазами ИИ: живые элементы и связи (без корзины) и текст элемента по запросу. */
export interface BoardSnapshot {
  readonly board: Board;
  readonly stored: StoredDocument;
  readonly elements: readonly BoardElement[];
  readonly connections: readonly Connection[];
  readonly richOf: (elementId: string) => readonly RichNode[] | null;
  /** Первая строка текста элемента (название секции, начало заметки). */
  readonly titleOf: (element: BoardElement) => string;
  readonly byKey: ReadonlyMap<string, BoardElement>;
  /** Ключи, которые носят несколько элементов (берётся первый по порядку создания). */
  readonly duplicateKeys: readonly string[];
}

const TITLE_LIMIT = 80;

function keyIndex(elements: readonly BoardElement[]) {
  const byKey = new Map<string, BoardElement>();
  const duplicates = new Set<string>();
  const ordered = [...elements].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  for (const element of ordered) {
    if (element.key === undefined) continue;
    if (byKey.has(element.key)) duplicates.add(element.key);
    else byKey.set(element.key, element);
  }
  return { byKey, duplicateKeys: [...duplicates] };
}

export async function readBoardSnapshot(
  project: OpenProject,
  boardId: BoardId,
): Promise<BoardSnapshot> {
  const board = readBoards(project.projectDoc.doc).items.find((item) => item.id === boardId);
  if (board === undefined) throw new Error(`Доска ${boardId} не найдена`);
  const stored = await project.openBoard(boardId);
  const elements = readElements(stored.doc).items.filter((element) => element.deletedAt === null);
  const live = new Set(elements.map((element) => element.id));
  const connections = readConnections(stored.doc).items.filter(
    (connection) =>
      connection.deletedAt === null &&
      [connection.from, connection.to].every(
        (end) => end.kind !== 'element' || live.has(end.elementId),
      ),
  );
  const richOf = (elementId: string) => {
    const fragment = textOf(stored.doc, elementId);
    return fragment === null ? null : fragmentToRich(fragment);
  };
  const titleOf = (element: BoardElement) => {
    const text = definitionFor(element.type).toPlainText(element, richOf(element.id));
    const first = text.split('\n').find((line) => line.trim() !== '') ?? '';
    return first.length > TITLE_LIMIT ? `${first.slice(0, TITLE_LIMIT - 1)}…` : first;
  };
  return { board, stored, elements, connections, richOf, titleOf, ...keyIndex(elements) };
}
