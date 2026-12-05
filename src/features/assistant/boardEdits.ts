import { z } from 'zod';
import { boundsOf } from '../../canvas';
import {
  ColorNameSchema,
  ElementKeySchema,
  err,
  ok,
  plainToRichText,
  type BoardId,
  type CommandEnvironment,
  type NewElement,
  type Result,
} from '../../core';
import {
  executeBoardCommand,
  executeProjectCommand,
  readElements,
  type OpenProject,
} from '../../data';
import { definitionFor, isKnownType } from '../../elements';
import type { BoardSnapshot } from './boardSnapshot';
import { createPlacer } from './sync/placement';

/** Элемент с текстом, который ИИ кладёт на доску: заметка, заголовок, рамка… */
export const NewTextElementSchema = z.object({
  type: z.string().min(1),
  text: z.string().max(20_000),
  key: ElementKeySchema.optional(),
  color: ColorNameSchema.optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  width: z.number().positive().max(10_000).optional(),
  height: z.number().positive().max(10_000).optional(),
});
export type NewTextElement = z.infer<typeof NewTextElementSchema>;

function checkTextElements(
  snapshot: BoardSnapshot,
  items: readonly NewTextElement[],
): string | null {
  const keys = new Set<string>();
  for (const item of items) {
    if (!isKnownType(item.type) || !definitionFor(item.type).richText)
      return `Тип «${item.type}» не принимает текст`;
    if (item.key === undefined) continue;
    if (snapshot.byKey.has(item.key) || keys.has(item.key)) return `Ключ «${item.key}» уже занят`;
    keys.add(item.key);
  }
  return null;
}

/**
 * Кладёт элементы с текстом одной транзакцией. Без координат — столбцом справа от содержимого
 * (стоящие элементы не двигаются). Возвращает ключи или id созданных.
 */
export function addTextElements(
  snapshot: BoardSnapshot,
  items: readonly NewTextElement[],
  environment: CommandEnvironment,
): Result<string[]> {
  const problem = checkTextElements(snapshot, items);
  if (problem !== null) return err(problem);
  const placer = createPlacer(snapshot.elements.filter((element) => element.parentId === null));
  const elements = items.map((item): NewElement => {
    const definition = definitionFor(item.type);
    const size = {
      width: item.width ?? definition.defaultSize.width,
      height: item.height ?? definition.defaultSize.height,
    };
    const placement =
      item.x === undefined || item.y === undefined
        ? placer.inNewColumn(size)
        : { x: item.x, y: item.y, ...size };
    return {
      type: item.type,
      placement,
      data: definition.createData(),
      richText: plainToRichText(item.text),
      ...(item.color === undefined ? {} : { color: item.color }),
      ...(item.key === undefined ? {} : { key: item.key }),
    };
  });
  const result = executeBoardCommand(
    snapshot.stored.doc,
    snapshot.board.id,
    { kind: 'createElements', elements },
    environment,
  );
  if (!result.ok) return result;
  const ids = result.value.createdIds ?? [];
  return ok(items.map((item, index) => item.key ?? ids[index] ?? ''));
}

const CARD = { width: 160, height: 150 };
const GAP = 48;

/** Новая доска внутри parent и её карточка справа от содержимого родителя — одним действием. */
export async function createChildBoard(
  project: OpenProject,
  parentId: BoardId,
  title: string,
  environment: CommandEnvironment,
): Promise<Result<BoardId>> {
  const created = executeProjectCommand(
    project.projectDoc.doc,
    { kind: 'createBoard', parentId, title },
    environment,
  );
  if (!created.ok) return created;
  if (created.value.createdId === undefined) return err('Доска не создана');
  const boardId = created.value.createdId as BoardId; // createBoard отдаёт id новой доски
  const parent = await project.openBoard(parentId);
  const live = readElements(parent.doc).items.filter((item) => item.deletedAt === null);
  const bounds = boundsOf(live);
  const card = executeBoardCommand(
    parent.doc,
    parentId,
    {
      kind: 'createElement',
      type: 'board',
      placement: {
        x: bounds === null ? 0 : bounds.x + bounds.width + GAP,
        y: bounds === null ? 0 : bounds.y,
        ...CARD,
      },
      data: { boardId },
    },
    environment,
  );
  return card.ok ? ok(boardId) : card;
}
