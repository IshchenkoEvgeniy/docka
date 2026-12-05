import {
  err,
  ok,
  plainToRichText,
  type CommandEnvironment,
  type CommandResult,
  type ElementId,
  type NewElement,
  type Result,
} from '../../../core';
import { executeBoardCommand } from '../../../data';
import type { BoardSnapshot } from '../boardSnapshot';
import type { SyncPlan } from './syncPlan';

/** Что сделала синхронизация — для короткого ответа ИИ. */
export interface SyncCounts {
  readonly createdKeys: readonly string[];
  readonly updatedKeys: readonly string[];
  readonly tasksAdded: number;
  readonly ticked: number;
  readonly links: number;
  readonly frames: number;
  readonly framesGrown: number;
}

export function countPlan(plan: SyncPlan): SyncCounts {
  return {
    createdKeys: plan.created.map((section) => section.input.key),
    updatedKeys: plan.updates.map((update) => update.key),
    tasksAdded:
      plan.updates.reduce((sum, update) => sum + update.added, 0) +
      plan.created.reduce((sum, section) => sum + (section.input.tasks?.length ?? 0), 0),
    ticked: plan.updates.reduce((sum, update) => sum + update.ticked, 0),
    links: plan.links.length,
    frames: plan.frames.length,
    framesGrown: plan.frameResizes.length,
  };
}

function newElements(plan: SyncPlan): NewElement[] {
  const frames = plan.frames.map((frame): NewElement => ({
    type: 'frame',
    key: frame.key,
    color: frame.color,
    placement: frame.placement,
    data: {},
    richText: plainToRichText(frame.title),
  }));
  const sections = plan.created.map((section): NewElement => ({
    type: 'section',
    key: section.input.key,
    placement: section.placement,
    data: section.data,
    ...(section.input.notes === undefined
      ? {}
      : { richText: plainToRichText(section.input.notes) }),
  }));
  // Рамки первыми: созданные позже элементы лежат выше.
  return [...frames, ...sections];
}

type Run = (command: Parameters<typeof executeBoardCommand>[2]) => Result<CommandResult>;

/** Создаёт новые элементы пачкой и дополняет карту «ключ → id». */
function createAll(run: Run, plan: SyncPlan, ids: Map<string, string>): Result<unknown> {
  const elements = newElements(plan);
  if (elements.length === 0) return ok(null);
  const created = run({ kind: 'createElements', elements });
  const createdIds = created.ok ? (created.value.createdIds ?? []) : [];
  elements.forEach((element, index) => {
    const id = createdIds[index];
    if (element.key !== undefined && id !== undefined) ids.set(element.key, id);
  });
  return created;
}

/** Правки существующих: задачи секций, размер рамок, новые связи. */
function changeAll(run: Run, plan: SyncPlan, ids: ReadonlyMap<string, string>): Result<unknown>[] {
  // id ниже взяты из документа доски или из ответа createElements.
  const idOf = (key: string) => ids.get(key) as ElementId | undefined;
  const results: Result<unknown>[] = [];
  for (const update of plan.updates)
    results.push(
      run({
        kind: 'updateElement',
        elementId: update.elementId as ElementId,
        changes: { data: { tasks: update.tasks ?? {} } },
      }),
    );
  for (const resize of plan.frameResizes)
    results.push(
      run({
        kind: 'resizeElement',
        elementId: resize.elementId as ElementId,
        placement: resize.placement,
      }),
    );
  for (const link of plan.links) {
    const from = idOf(link.from);
    const to = idOf(link.to);
    if (from === undefined || to === undefined) continue;
    results.push(
      run({
        kind: 'createConnection',
        from: { kind: 'element', elementId: from, side: 'auto' },
        to: { kind: 'element', elementId: to, side: 'auto' },
      }),
    );
  }
  return results;
}

/**
 * Применяет план одной транзакцией (один шаг в журнале устройства ИИ). Ключи новых элементов
 * сопоставляются с id по порядку пачки.
 */
export function applySync(
  snapshot: BoardSnapshot,
  plan: SyncPlan,
  environment: CommandEnvironment,
): Result<SyncCounts> {
  const { doc } = snapshot.stored;
  const run: Run = (command) => executeBoardCommand(doc, snapshot.board.id, command, environment);
  const ids = new Map<string, string>(
    snapshot.elements.flatMap((element) =>
      element.key === undefined ? [] : [[element.key, element.id]],
    ),
  );
  const failures: string[] = [];
  doc.transact(() => {
    for (const result of [createAll(run, plan, ids), ...changeAll(run, plan, ids)])
      if (!result.ok) failures.push(result.error);
  });
  const [failure] = failures;
  return failure === undefined ? ok(countPlan(plan)) : err(failure);
}
