import {
  ElementKeySchema,
  err,
  ok,
  type BoardElement,
  type CommandEnvironment,
  type ElementId,
  type Result,
} from '../../core';
import { executeBoardCommand } from '../../data';
import type { BoardSnapshot } from './boardSnapshot';

export interface KeyAssignment {
  readonly elementId: string;
  readonly key: string;
}

/** Проверка: элемент на доске, ключ допустим, не занят другим элементом и не повторяется. */
function checkAssignments(
  snapshot: BoardSnapshot,
  assignments: readonly KeyAssignment[],
): Result<readonly KeyAssignment[]> {
  const ids = new Set<string>(snapshot.elements.map((element) => element.id));
  const seen = new Map<string, string>();
  for (const { elementId, key } of assignments) {
    if (!ids.has(elementId)) return err(`Элемент ${elementId} не найден на доске`);
    if (!ElementKeySchema.safeParse(key).success)
      return err(`Ключ «${key}»: только латиница, цифры, «.», «_», «-», до 64 символов`);
    const owner = snapshot.byKey.get(key);
    if (owner !== undefined && owner.id !== elementId)
      return err(`Ключ «${key}» уже у элемента ${owner.id}`);
    const twin = seen.get(key);
    if (twin !== undefined && twin !== elementId)
      return err(`Ключ «${key}» указан для двух элементов: ${twin} и ${elementId}`);
    seen.set(key, elementId);
  }
  return ok(assignments);
}

/**
 * Присваивает ключи элементам без ключа (перевод старой карты на синхронизацию, ADR 0019):
 * всё или ничего, одной транзакцией. Возвращает число изменённых элементов.
 */
export function assignKeys(
  snapshot: BoardSnapshot,
  assignments: readonly KeyAssignment[],
  environment: CommandEnvironment,
): Result<number> {
  const checked = checkAssignments(snapshot, assignments);
  if (!checked.ok) return checked;
  const byId = new Map<string, BoardElement>(
    snapshot.elements.map((element) => [element.id, element]),
  );
  const changed = checked.value.filter(({ elementId, key }) => byId.get(elementId)?.key !== key);
  const failures: string[] = [];
  snapshot.stored.doc.transact(() => {
    for (const { elementId, key } of changed) {
      const result = executeBoardCommand(
        snapshot.stored.doc,
        snapshot.board.id,
        // id проверен по элементам доски выше.
        { kind: 'updateElement', elementId: elementId as ElementId, changes: { key } },
        environment,
      );
      if (!result.ok) failures.push(result.error);
    }
  });
  const [failure] = failures;
  return failure === undefined ? ok(changed.length) : err(failure);
}
