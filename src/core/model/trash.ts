import { boardPath, type Board } from './board';
import type { BoardId, Timestamp } from './ids';

/** Сколько удалённое лежит в корзине до окончательного удаления (ТЗ, раздел 3). */
export const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

/** Пора ли удалить запись из корзины окончательно. */
export function isTrashExpired(deletedAt: Timestamp | null, now: Timestamp): boolean {
  return deletedAt !== null && now - deletedAt >= TRASH_RETENTION_MS;
}

/** Доска (папка) в корзине — если удалена она сама или любая выше неё. */
export function isBoardInTrash<Id extends string = BoardId>(
  boardId: Id,
  parentOf: (id: Id) => Id | null | undefined,
  deletedAtOf: (id: Id) => Timestamp | null | undefined,
): boolean {
  return boardPath(boardId, parentOf).some((id) => {
    const deletedAt = deletedAtOf(id);
    return deletedAt !== null && deletedAt !== undefined;
  });
}

/** Доски вне корзины: у вложенных в удалённую доску своей отметки об удалении нет. */
export function boardsOutsideTrash(boards: readonly Board[]): Board[] {
  const byId = new Map(boards.map((board) => [board.id, board]));
  return boards.filter(
    (board) =>
      !isBoardInTrash(
        board.id,
        (id) => byId.get(id)?.parentId,
        (id) => byId.get(id)?.deletedAt,
      ),
  );
}
