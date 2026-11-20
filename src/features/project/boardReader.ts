import { BoardIdSchema } from '../../core';
import type { OpenProject } from '../../data';
import { readBoardContent } from '../board';
import type { BoardReader } from '../export';

/** Закрытая доска открывается на время экспорта и закрывается снова, открытая остаётся как есть. */
export function createBoardReader(project: OpenProject): BoardReader {
  return async (boardId) => {
    const parsed = BoardIdSchema.safeParse(boardId);
    if (!parsed.success) return null;
    const wasOpen = project.openBoardIds().includes(parsed.data);
    const stored = await project.openBoard(parsed.data);
    return {
      ...readBoardContent(stored.doc),
      release: () => (wasOpen ? Promise.resolve() : project.closeBoard(parsed.data)),
    };
  };
}
