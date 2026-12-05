import { z } from 'zod';
import { LegendStatusSchema, type BoardElement } from '../../core';
import type { TaskItemData } from '../taskItems';
import { SECTION_TYPE, SECTION_VIEWS, SectionDataSchema, type SectionData } from './schema';
import type { SchemeNode } from './scheme';

/**
 * Секция глазами синхронизации ИИ (ADR 0019): что приходит на вход, как из этого строится новая
 * секция и как в существующую добавляется только новое. Главная — доска: ничего не снимается,
 * не переименовывается и не удаляется.
 */
const KeySchema = z.string().regex(/^[A-Za-z0-9._-]{1,64}$/);

export const SectionTaskInputSchema = z.object({
  key: KeySchema.optional(),
  text: z.string().trim().min(1).max(2000),
  done: z.boolean().default(false),
});
export type SectionTaskInput = z.infer<typeof SectionTaskInputSchema>;

export interface SchemeInput {
  readonly text: string;
  readonly children?: readonly SchemeInput[] | undefined;
}
export const SchemeInputSchema: z.ZodType<SchemeInput> = z.lazy(() =>
  z.object({
    text: z.string().trim().min(1).max(500),
    children: z.array(SchemeInputSchema).max(50).optional(),
  }),
);

/** Поля data секции, которые задаёт ИИ. */
export const SectionInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  status: LegendStatusSchema.nullable().optional(),
  foundation: z.boolean().optional(),
  view: z.enum(SECTION_VIEWS).optional(),
  tasks: z.array(SectionTaskInputSchema).max(300).optional(),
  scheme: z.array(SchemeInputSchema).max(50).optional(),
});
export type SectionInput = z.infer<typeof SectionInputSchema>;

export const isSectionElement = (element: BoardElement): boolean => element.type === SECTION_TYPE;

/** data секции или null, если элемент не секция или данные битые. */
export function sectionDataOf(element: BoardElement): SectionData | null {
  if (!isSectionElement(element)) return null;
  const parsed = SectionDataSchema.safeParse(element.data);
  return parsed.success ? parsed.data : null;
}

function taskRecord(task: SectionTaskInput, order: number): TaskItemData {
  return {
    text: task.text,
    done: task.done,
    order,
    ...(task.key === undefined ? {} : { key: task.key }),
  };
}

function schemeRecords(nodes: readonly SchemeInput[], newId: () => string) {
  const records: Record<string, SchemeNode> = {};
  let order = 0;
  const walk = (level: readonly SchemeInput[], parentId: string | null): void => {
    for (const node of level) {
      const id = newId();
      order += 1;
      records[id] = { text: node.text, parentId, order };
      walk(node.children ?? [], id);
    }
  };
  walk(nodes, null);
  return records;
}

/** data новой секции целиком из входа. */
export function newSectionData(input: SectionInput, newId: () => string): SectionData {
  const tasks = (input.tasks ?? []).map((task, index): [string, TaskItemData] => [
    newId(),
    taskRecord(task, index + 1),
  ]);
  return {
    title: input.title,
    ...(input.status === undefined ? {} : { status: input.status }),
    ...(input.foundation === undefined ? {} : { foundation: input.foundation }),
    ...(input.view === undefined ? {} : { view: input.view }),
    ...(tasks.length === 0 ? {} : { tasks: Object.fromEntries(tasks) }),
    ...(input.scheme === undefined || input.scheme.length === 0
      ? {}
      : { scheme: schemeRecords(input.scheme, newId) }),
  };
}

export interface TaskMerge {
  /** Изменения поля tasks (по id пункта, по полям) или null — менять нечего. */
  readonly tasks: Record<string, Partial<TaskItemData>> | null;
  readonly added: number;
  readonly ticked: number;
}

type Existing = readonly (TaskItemData & { readonly id: string })[];

/** Пункт для входной задачи: по ключу, иначе по точному тексту (включая удалённые на доске). */
function matchTask(existing: Existing, task: SectionTaskInput) {
  const byKey = task.key === undefined ? undefined : existing.find((item) => item.key === task.key);
  return byKey ?? existing.find((item) => item.text.trim() === task.text);
}

/**
 * Добавляет в секцию только новые задачи и отмечает сделанные (ADR 0019, решения 6–7):
 * отметку не снимает, текст не меняет, удалённый на доске пункт не воскрешает. Совпадение по
 * тексту дописывает пункту ключ.
 */
export function mergeSectionTasks(
  data: SectionData,
  tasks: readonly SectionTaskInput[],
  newId: () => string,
): TaskMerge {
  const existing: Existing = Object.entries(data.tasks ?? {}).map(([id, item]) => ({
    ...item,
    id,
  }));
  let order = existing.reduce((max, item) => Math.max(max, item.order), 0);
  const changes: Record<string, Partial<TaskItemData>> = {};
  let added = 0;
  let ticked = 0;
  for (const task of tasks) {
    const found = matchTask([...existing, ...pending(changes)], task);
    if (found === undefined) {
      order += 1;
      changes[newId()] = taskRecord(task, order);
      added += 1;
      continue;
    }
    if (found.removed === true || found.id in changes) continue;
    const change: Partial<TaskItemData> = {
      ...(task.done && !found.done ? { done: true } : {}),
      ...(task.key !== undefined && found.key === undefined ? { key: task.key } : {}),
    };
    if (change.done === true) ticked += 1;
    if (Object.keys(change).length > 0) changes[found.id] = change;
  }
  return { tasks: Object.keys(changes).length === 0 ? null : changes, added, ticked };
}

/** Новые пункты этой же синхронизации: повтор задачи во входе не создаёт двойник. */
function pending(changes: Record<string, Partial<TaskItemData>>): Existing {
  return Object.entries(changes).flatMap(([id, item]) =>
    item.text === undefined || item.order === undefined
      ? []
      : [{ text: item.text, done: item.done ?? false, order: item.order, id }],
  );
}
