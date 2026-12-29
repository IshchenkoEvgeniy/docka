import { boardsOutsideTrash, type Board, type BoardId } from '../core';
import { readBoards, readElements, withBoard, type OpenProject } from '../data';
import { ToolError } from './toolError';

/** Доски проекта без корзины. */
export function liveBoards(project: OpenProject): Board[] {
  return boardsOutsideTrash(readBoards(project.projectDoc.doc).items);
}

/** Доска по id или названию (без учёта регистра); несколько с одним названием — ошибка с id. */
export function pickBoard(project: OpenProject, query: string): Board {
  const boards = liveBoards(project);
  const byId = boards.find((board) => board.id === query);
  if (byId !== undefined) return byId;
  const wanted = query.trim().toLocaleLowerCase();
  const found = boards.filter((board) => board.title.trim().toLocaleLowerCase() === wanted);
  const [first] = found;
  if (found.length === 1 && first !== undefined) return first;
  if (found.length === 0)
    throw new ToolError(`Доска «${query}» не найдена. Список досок — инструмент list_boards`);
  const ids = found.map((board) => board.id).join(', ');
  throw new ToolError(`Несколько досок «${query}»: укажите id (${ids})`);
}

/** Число элементов на доске без корзины. */
export function countElements(project: OpenProject, boardId: BoardId): Promise<number> {
  return withBoard(
    project,
    boardId,
    (stored) => readElements(stored.doc).items.filter((item) => item.deletedAt === null).length,
  );
}

/** Дерево досок текстом: отступ на уровень, `id · название · N элементов`. */
export async function boardTreeText(project: OpenProject): Promise<string> {
  const boards = liveBoards(project);
  const children = new Map<BoardId | null, Board[]>();
  for (const board of boards) {
    const siblings = children.get(board.parentId) ?? [];
    siblings.push(board);
    children.set(board.parentId, siblings);
  }
  const lines: string[] = [];
  const walk = async (parentId: BoardId | null, depth: number): Promise<void> => {
    const level = [...(children.get(parentId) ?? [])].sort((a, b) => a.createdAt - b.createdAt);
    for (const board of level) {
      const count = await countElements(project, board.id);
      lines.push(`${'  '.repeat(depth)}${board.id} · ${board.title} · ${String(count)} эл.`);
      await walk(board.id, depth + 1);
    }
  };
  await walk(project.meta.rootBoardId, 1);
  const root = boards.find((board) => board.id === project.meta.rootBoardId);
  if (root !== undefined)
    lines.unshift(
      `${root.id} · ${root.title} (корень) · ${String(await countElements(project, root.id))} эл.`,
    );
  return lines.join('\n');
}
