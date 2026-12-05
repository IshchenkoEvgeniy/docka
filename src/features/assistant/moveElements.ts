import { z } from 'zod';
import { err, ok, type BoardElement, type CommandEnvironment, type Result } from '../../core';
import { executeBoardCommand } from '../../data';
import type { BoardSnapshot } from './boardSnapshot';

/**
 * Явная перестановка элементов ИИ (move_elements, ADR 0019): синхронизация ничего не двигает,
 * а этот инструмент делает это по прямой просьбе человека — например, «сделай карту
 * компактнее». Всё одной транзакцией; неизвестный элемент — ошибка без правок.
 */
export const ElementMoveSchema = z.object({
  ref: z.string().min(1),
  x: z.number(),
  y: z.number(),
  width: z.number().positive().max(10_000).optional(),
  height: z.number().positive().max(10_000).optional(),
});
export type ElementMove = z.infer<typeof ElementMoveSchema>;

function resolve(
  snapshot: BoardSnapshot,
  moves: readonly ElementMove[],
): Result<{ element: BoardElement; move: ElementMove }[]> {
  const byId = new Map<string, BoardElement>(snapshot.elements.map((item) => [item.id, item]));
  const resolved: { element: BoardElement; move: ElementMove }[] = [];
  const seen = new Set<string>();
  for (const move of moves) {
    const element = snapshot.byKey.get(move.ref) ?? byId.get(move.ref);
    if (element === undefined) return err(`Элемент «${move.ref}» не найден на доске`);
    if (element.locked) return err(`Элемент «${move.ref}» закреплён — его не двигаю`);
    if (seen.has(element.id)) return err(`Элемент «${move.ref}» указан дважды`);
    seen.add(element.id);
    resolved.push({ element, move });
  }
  return ok(resolved);
}

/** Переставляет и при необходимости меняет размер; возвращает число изменённых элементов. */
export function moveBoardElements(
  snapshot: BoardSnapshot,
  moves: readonly ElementMove[],
  environment: CommandEnvironment,
): Result<number> {
  const resolved = resolve(snapshot, moves);
  if (!resolved.ok) return resolved;
  const { doc } = snapshot.stored;
  const run = (command: Parameters<typeof executeBoardCommand>[2]) =>
    executeBoardCommand(doc, snapshot.board.id, command, environment);
  const failures: string[] = [];
  doc.transact(() => {
    for (const { element, move } of resolved.value) {
      const width = move.width ?? element.width;
      const height = move.height ?? element.height;
      const result =
        width === element.width && height === element.height
          ? run({ kind: 'moveElements', moves: [{ elementId: element.id, x: move.x, y: move.y }] })
          : run({
              kind: 'resizeElement',
              elementId: element.id,
              placement: { x: move.x, y: move.y, width, height },
            });
      if (!result.ok) failures.push(result.error);
    }
  });
  const [failure] = failures;
  return failure === undefined ? ok(resolved.value.length) : err(failure);
}
