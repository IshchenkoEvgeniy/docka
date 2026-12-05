import { z } from 'zod';
import { ColorNameSchema } from './color';
import { BoardIdSchema, TimestampSchema, type BoardId } from './ids';
import { TagSetSchema } from './tag';

export const BOARD_BACKGROUNDS = ['plain', 'dots', 'grid'] as const;
export type BoardBackground = (typeof BOARD_BACKGROUNDS)[number];

/** Статусы легенды карты развития (ADR 0017, 0018): у досок и секций, от идеи к готовому. */
export const LEGEND_STATUSES = ['idea', 'planned', 'ready', 'inProgress', 'done'] as const;
export const LegendStatusSchema = z.enum(LEGEND_STATUSES);
export type LegendStatus = z.infer<typeof LegendStatusSchema>;

export const BoardSchema = z.object({
  id: BoardIdSchema,
  title: z.string().max(200),
  /** null — корневая доска проекта. */
  parentId: BoardIdSchema.nullable(),
  icon: z.string().max(32).nullable(),
  color: ColorNameSchema,
  background: z.enum(BOARD_BACKGROUNDS),
  tags: TagSetSchema,
  /** Статус секции карты развития; null — без статуса. Поля нет у досок до ADR 0017. */
  status: LegendStatusSchema.nullable().default(null),
  /** Пунктирная рамка: доска — часть основы (движок, общие системы). */
  foundation: z.boolean().default(false),
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
  /** Момент удаления в корзину; null — доска не удалена. Вложенные доски скрыты вместе с ней. */
  deletedAt: TimestampSchema.nullable(),
});
export type Board = z.infer<typeof BoardSchema>;

/** Родитель в дереве: null — корень, undefined — записи нет. Деревья: доски, папки документов. */
type ParentLookup<Id extends string> = (id: Id) => Id | null | undefined;

/**
 * Путь от корня до доски (или папки) включительно — для хлебных крошек.
 * Если дерево повреждено (цикл или ссылка на несуществующую запись), путь обрывается на проблеме.
 */
export function boardPath<Id extends string = BoardId>(id: Id, parentOf: ParentLookup<Id>): Id[] {
  const path: Id[] = [];
  const seen = new Set<Id>();
  let current: Id | null | undefined = id;
  while (current !== null && current !== undefined && !seen.has(current)) {
    seen.add(current);
    path.unshift(current);
    current = parentOf(current);
  }
  return path;
}

/** Создаст ли перенос доски (папки) внутрь newParent цикл: внутрь самой себя или потомка. */
export function wouldCreateCycle<Id extends string = BoardId>(
  board: Id,
  newParent: Id,
  parentOf: ParentLookup<Id>,
): boolean {
  return boardPath(newParent, parentOf).includes(board);
}
