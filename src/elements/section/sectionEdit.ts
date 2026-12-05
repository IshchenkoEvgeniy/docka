import { z } from 'zod';
import { LegendStatusSchema, err, ok, type Result } from '../../core';
import type { TaskItemData } from '../taskItems';
import { SECTION_VIEWS, type SectionData } from './schema';
import { SectionTaskInputSchema, mergeSectionTasks } from './sync';

/**
 * Явная правка секции ИИ (ADR 0019, `update_section`): в отличие от синхронизации меняет то,
 * что попросили, — например, ИИ, пишущий код игры, отмечает сделанное. Задача указывается
 * ключом или точным текстом; неизвестная задача — ошибка, секция не меняется.
 */
export const SectionEditSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  status: LegendStatusSchema.nullable().optional(),
  foundation: z.boolean().optional(),
  view: z.enum(SECTION_VIEWS).optional(),
  tick: z.array(z.string().min(1)).max(300).optional(),
  untick: z.array(z.string().min(1)).max(300).optional(),
  addTasks: z.array(SectionTaskInputSchema).max(300).optional(),
  removeTasks: z.array(z.string().min(1)).max(300).optional(),
});
export type SectionEdit = z.infer<typeof SectionEditSchema>;

function findTask(data: SectionData, ref: string): string | null {
  const live = Object.entries(data.tasks ?? {}).filter(([, item]) => item.removed !== true);
  const byKey = live.find(([, item]) => item.key === ref);
  const byText = live.find(([, item]) => item.text.trim() === ref.trim());
  return (byKey ?? byText)?.[0] ?? null;
}

function taskChanges(
  data: SectionData,
  edit: SectionEdit,
): Result<Record<string, Partial<TaskItemData>>> {
  const changes: Record<string, Partial<TaskItemData>> = {};
  const groups: readonly [readonly string[] | undefined, Partial<TaskItemData>][] = [
    [edit.tick, { done: true }],
    [edit.untick, { done: false }],
    [edit.removeTasks, { removed: true }],
  ];
  for (const [refs, change] of groups) {
    for (const ref of refs ?? []) {
      const id = findTask(data, ref);
      if (id === null) return err(`Задача «${ref}» не найдена в секции`);
      changes[id] = { ...changes[id], ...change };
    }
  }
  return ok(changes);
}

/** Изменения data секции и что сделано — для ответа ИИ. */
export function sectionEditChanges(
  data: SectionData,
  edit: SectionEdit,
  newId: () => string,
): Result<{ readonly data: Record<string, unknown>; readonly report: readonly string[] }> {
  const tasks = taskChanges(data, edit);
  if (!tasks.ok) return tasks;
  const added = mergeSectionTasks(data, edit.addTasks ?? [], newId);
  const allTasks = { ...tasks.value, ...(added.tasks ?? {}) };
  const fields = Object.fromEntries(
    (['title', 'status', 'foundation', 'view'] as const).flatMap((field) =>
      edit[field] === undefined ? [] : [[field, edit[field]]],
    ),
  );
  const report = [
    ...Object.keys(fields).map((field) => `${field} изменено`),
    ...(edit.tick?.length ? [`отмечено задач: ${String(edit.tick.length)}`] : []),
    ...(edit.untick?.length ? [`снято отметок: ${String(edit.untick.length)}`] : []),
    ...(edit.removeTasks?.length ? [`удалено задач: ${String(edit.removeTasks.length)}`] : []),
    ...(added.added > 0 ? [`добавлено задач: ${String(added.added)}`] : []),
  ];
  const changes = { ...fields, ...(Object.keys(allTasks).length === 0 ? {} : { tasks: allTasks }) };
  return ok({ data: changes, report });
}
