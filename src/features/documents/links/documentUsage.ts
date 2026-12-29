import type * as Y from 'yjs';
import { boardsOutsideTrash, type Board, type BoardId, type DocumentId } from '../../../core';
import { readBoards, readElements, type OpenProject } from '../../../data';
import { definitionFor } from '../../../elements';

/** Доска, на которой лежат карточки документа. */
export interface DocumentPlacement {
  readonly boardId: BoardId;
  readonly title: string;
  readonly count: number;
}

/** Сколько карточек документа на доске (по цели элемента из реестра, без проверки типа). */
export function countOnBoard(doc: Y.Doc, documentId: string): number {
  return readElements(doc).items.filter((element) => {
    if (element.deletedAt !== null) return false;
    const target = definitionFor(element.type).target(element);
    return target?.kind === 'document' && target.id === documentId;
  }).length;
}

const liveBoards = (doc: Y.Doc): Board[] => boardsOutsideTrash(readBoards(doc).items);

/**
 * Где лежит документ (ADR 0014): доски с его карточками. Считается по запросу — открываются
 * все доски, не открытые закрываются после подсчёта (как места сущности, ADR 0004).
 */
export async function findDocumentUsage(
  project: OpenProject,
  documentId: DocumentId,
): Promise<DocumentPlacement[]> {
  const found: DocumentPlacement[] = [];
  for (const board of liveBoards(project.projectDoc.doc)) {
    const wasOpen = project.openBoardIds().includes(board.id);
    const stored = await project.openBoard(board.id);
    const count = countOnBoard(stored.doc, documentId);
    if (!wasOpen) await project.closeBoard(board.id);
    if (count > 0) found.push({ boardId: board.id, title: board.title, count });
  }
  return found;
}
