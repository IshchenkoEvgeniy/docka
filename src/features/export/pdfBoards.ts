import type { BoardElement, Connection } from '../../core';
import { definitionFor, type BoardDirectory, type ElementRuntime } from '../../elements';
import type { ExportPlan } from './plan';

/** Содержимое другой доски проекта для страниц вложенных досок. */
export interface BoardContent {
  readonly elements: ReadonlyMap<string, BoardElement>;
  readonly connections: ReadonlyMap<string, Connection>;
  /** Тексты карточек этой доски (они живут в её документе, а не в документе текущей). */
  readonly textOf: ElementRuntime['textOf'];
  /** Доска больше не нужна: закрыть, если её открыли только ради экспорта. */
  readonly release: () => Promise<void>;
}

/** Чтение доски проекта по id; null — доску прочитать нельзя. */
export type BoardReader = (boardId: string) => Promise<BoardContent | null>;

function readingOrder(left: BoardElement, right: BoardElement): number {
  return left.y - right.y || left.x - right.x;
}

/**
 * Доски, на которые ведут карточки плана, в порядке чтения (сверху вниз, слева направо).
 * Уже показанные (visited) и удалённые в корзину пропускаются — так цикл ссылок не зациклит экспорт.
 */
export function nestedBoardIds(
  plan: ExportPlan,
  boards: BoardDirectory | null,
  visited: ReadonlySet<string>,
): string[] {
  const found: string[] = [];
  for (const element of [...plan.elements.values()].sort(readingOrder)) {
    const target = definitionFor(element.type).target(element);
    if (target?.kind !== 'board' || visited.has(target.id) || found.includes(target.id)) continue;
    const board = boards?.get(target.id) ?? null;
    if (board === null || board.deleted) continue;
    found.push(target.id);
  }
  return found;
}
