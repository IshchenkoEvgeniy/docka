import { z } from 'zod';

/** Предел текста пункта: поле и вставка обрезают по нему, иначе карточка перестала бы читаться. */
export const TASK_TEXT_LIMIT = 2000;

/**
 * Пункты задач чек-листа и секции: объект по id (в Yjs — вложенные карты), поэтому отметки
 * и правки разных пунктов с разных устройств не затирают друг друга. Удалённый — removed.
 */
export const TaskItemSchema = z.object({
  text: z.string().max(TASK_TEXT_LIMIT),
  done: z.boolean(),
  order: z.number(),
  removed: z.boolean().optional(),
  /** Внешний ключ задачи для синхронизации ИИ (ADR 0019). */
  key: z
    .string()
    .regex(/^[A-Za-z0-9._-]{1,64}$/)
    .optional(),
});
export const TaskItemsSchema = z.record(z.string(), TaskItemSchema);
export type TaskItemData = z.infer<typeof TaskItemSchema>;
export type TaskItem = TaskItemData & { readonly id: string };

/** Живые пункты по порядку; при равном order — по id, одинаково на всех устройствах. */
export function liveTaskItems(
  items: Readonly<Record<string, TaskItemData>> | undefined,
): TaskItem[] {
  return Object.entries(items ?? {})
    .filter(([, item]) => item.removed !== true)
    .map(([id, item]) => ({ ...item, id }))
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
}

export interface TaskCount {
  readonly done: number;
  readonly total: number;
}

/** Прогресс: пустые пункты (только что добавленные) не считаются. */
export function countTasks(items: readonly TaskItem[]): TaskCount {
  const filled = items.filter((item) => item.text.trim() !== '');
  return { done: filled.filter((item) => item.done).length, total: filled.length };
}

/** Строки вставленного списка без маркеров «-», «•», «1.» и «[ ]»; пустые пропускаются. */
export function taskLines(text: string): string[] {
  return text
    .split(/\r\n?|\n/)
    .map((line) => line.replace(/^\s*(?:(?:[-*+•]|\d+[.)])\s+)?(?:\[[ xXхХ]?\]\s*)?/, '').trim())
    .filter((line) => line !== '');
}

/** Новые пункты с текстами texts сразу после item. */
export function tasksAfter(
  texts: readonly string[],
  item: TaskItem,
  next: TaskItem | undefined,
  newId: () => string,
): Record<string, TaskItemData> {
  const step = next === undefined ? 1 : (next.order - item.order) / (texts.length + 1);
  return Object.fromEntries(
    texts.map((text, index) => [
      newId(),
      {
        text: text.slice(0, TASK_TEXT_LIMIT),
        done: false,
        order: item.order + step * (index + 1),
      },
    ]),
  );
}

/** Порядок нового пункта между item и следующим за ним (или в конце). */
export function orderAfter(item: TaskItem | undefined, next: TaskItem | undefined): number {
  if (item === undefined) return next === undefined ? 1 : next.order - 1;
  return next === undefined ? item.order + 1 : (item.order + next.order) / 2;
}
