import type { BoardElement } from '../../core';
import { definitionFor } from '../../elements';
import type { BoardSnapshot } from './boardSnapshot';

export interface OutlineOptions {
  /** Только эти типы элементов (`section`, `frame`…); пусто — все. */
  readonly types?: readonly string[];
  /** Маркер последней синхронизации доски (если есть). */
  readonly marker?: string | null;
}

/** Строка элемента: ключ или id, тип, первая строка текста и сводка типа. */
function line(snapshot: BoardSnapshot, element: BoardElement): string {
  const summary = definitionFor(element.type).summary(element);
  return [element.key ?? element.id, element.type, snapshot.titleOf(element), summary]
    .filter((part) => part !== '')
    .join(' · ');
}

/** Порядок на доске сверху вниз, слева направо: обзор читается как карта. */
const byPosition = (a: BoardElement, b: BoardElement) => a.y - b.y || a.x - b.x;

/**
 * Обзор доски для ИИ одной строкой на элемент (ADR 0019): сначала элементы с ключом, затем без
 * ключа (у них id — его передают в assign_keys). Подробности — read_elements.
 */
export function boardOutline(snapshot: BoardSnapshot, options: OutlineOptions = {}): string {
  const types = options.types ?? [];
  const shown = snapshot.elements
    .filter((element) => types.length === 0 || types.includes(element.type))
    .sort(byPosition);
  const keyed = shown.filter((element) => element.key !== undefined);
  const plain = shown.filter((element) => element.key === undefined);
  const head = [
    `Доска «${snapshot.board.title}» · ${snapshot.board.id}`,
    `элементов ${String(snapshot.elements.length)}, связей ${String(snapshot.connections.length)}`,
    ...(options.marker === undefined || options.marker === null
      ? []
      : [`маркер синхронизации ${options.marker}`]),
  ].join(' · ');
  const warnings =
    snapshot.duplicateKeys.length === 0
      ? []
      : [`Повторяются ключи (берётся первый элемент): ${snapshot.duplicateKeys.join(', ')}`];
  return [
    head,
    ...warnings,
    ...(keyed.length === 0
      ? []
      : ['С ключом:', ...keyed.map((element) => line(snapshot, element))]),
    ...(plain.length === 0
      ? []
      : ['Без ключа:', ...plain.map((element) => line(snapshot, element))]),
  ].join('\n');
}
