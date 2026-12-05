import { BOARD_STATUSES, type BoardElement, type BoardId } from '../../core';
import { definitionFor } from '../../elements';
import { t } from '../../i18n';
import type { MenuEntry } from '../../ui';
import { mark } from './connectionMenu';
import type { BoardModel } from './model';

/**
 * Статус секции карты развития у доски, на которую ведёт карточка (ADR 0017).
 * Пункты есть у любого элемента с целью «доска», без проверки имени типа.
 */
export function sectionEntries(model: BoardModel, element: BoardElement): MenuEntry[] {
  const target = definitionFor(element.type).target(element);
  const markSection = model.host.markSection;
  const board = target?.kind === 'board' ? model.host.boards?.get(target.id) : undefined;
  if (target === null || markSection === null || board === undefined || board === null) return [];
  if (board.deleted) return [];
  const boardId = target.id as BoardId; // цель карточки доски — id доски проекта
  const choose = (status: (typeof BOARD_STATUSES)[number] | null, label: string): MenuEntry => ({
    kind: 'action',
    id: `section-${status ?? 'none'}`,
    label: mark(board.status === status, label),
    onSelect: () => {
      markSection(boardId, { status });
    },
  });
  return [
    { kind: 'heading', id: 'section', label: t('board.menu.status') },
    ...BOARD_STATUSES.map((status) => choose(status, t(`elements.board.status.${status}`))),
    choose(null, t('board.menu.noStatus')),
    {
      kind: 'action',
      id: 'section-foundation',
      label: mark(board.foundation, t('board.menu.foundation')),
      onSelect: () => {
        markSection(boardId, { foundation: !board.foundation });
      },
    },
    { kind: 'separator', id: 'section-end' },
  ];
}
