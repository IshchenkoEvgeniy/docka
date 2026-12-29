import type { BoardId } from '../../core';
import type { ProjectActions } from './projectActions';
import type { ProjectHealth } from './projectHealth';

/** Доска уже создана: без карточки она всё равно открывается, а о сбое сообщается. */
export function placeBoardCard(
  actions: ProjectActions,
  health: ProjectHealth,
  parentId: BoardId,
  created: BoardId,
): Promise<void> {
  return actions.addBoardCard(parentId, created).catch((error: unknown) => {
    console.error('Карточка доски не добавлена', error);
    health.warn('boardCard');
  });
}
