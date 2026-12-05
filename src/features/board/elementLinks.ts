import type { BoardElement, Connection } from '../../core';
import { definitionFor, type ElementLinks, type LinkedElement } from '../../elements';
import type { BoardModel } from './model';

/** Подпись соседа: первая строка его текста (у секции — название). */
function linkedElement(model: BoardModel, element: BoardElement): LinkedElement {
  const definition = definitionFor(element.type);
  const text = definition.toPlainText(element, model.richTextOf(element.id));
  return {
    id: element.id,
    title: (text.split('\n')[0] ?? '').trim(),
    typeLabel: definition.label(),
  };
}

/**
 * Соседи элемента по стрелкам на доске. На карте развития стрелка идёт от основы к тому, что на
 * ней строится: входящие — «зависит от», исходящие — «открывает». Удалённые стрелки и элементы
 * не показываются; один сосед — один раз, даже если стрелок несколько.
 */
export function elementLinks(
  model: BoardModel,
  elementId: string,
  connections: ReadonlyMap<string, Connection>,
  elements: ReadonlyMap<string, BoardElement>,
): ElementLinks {
  const incoming = new Map<string, LinkedElement>();
  const outgoing = new Map<string, LinkedElement>();
  const add = (target: Map<string, LinkedElement>, otherId: string): void => {
    const other = elements.get(otherId);
    if (other?.deletedAt !== null || target.has(otherId)) return;
    target.set(otherId, linkedElement(model, other));
  };
  for (const connection of connections.values()) {
    if (connection.deletedAt !== null) continue;
    const { from, to } = connection;
    if (from.kind !== 'element' || to.kind !== 'element') continue;
    if (to.elementId === elementId && from.elementId !== elementId) add(incoming, from.elementId);
    if (from.elementId === elementId && to.elementId !== elementId) add(outgoing, to.elementId);
  }
  return { incoming: [...incoming.values()], outgoing: [...outgoing.values()] };
}
