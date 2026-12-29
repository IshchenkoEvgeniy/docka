import { GRID_SIZE } from '../../canvas';
import type { BoardElement, ElementId, NewElement } from '../../core';
import { compareInColumn, definitionFor, withRegionContents } from '../../elements';
import { selectedElements } from './boardActions';
import { copyContent, type ClipboardContent } from './clipboard';
import { slotKeys } from './columnOrder';
import { deleteSelectedLines } from './lines';
import { withMindMapBranches } from './mindMapActions';
import type { BoardModel } from './model';
import { placeElements } from './references';

const COLUMN_GAP = 16;

/** Выделенное вместе с карточками выделенных колонок (они идут сразу за своей колонкой). */
function withChildren(model: BoardModel, selected: readonly BoardElement[]): BoardElement[] {
  const all = [...model.elements.getSnapshot().values()];
  const ids = new Set(selected.map((element) => element.id));
  const result: BoardElement[] = [];
  for (const element of selected) {
    if (element.parentId !== null && ids.has(element.parentId)) continue;
    result.push(element);
    if (definitionFor(element.type).container)
      result.push(...all.filter((child) => child.parentId === element.id).sort(compareInColumn));
  }
  return result;
}

/** Всё, что попадает в копию: содержимое рамок, ветки карт, карточки колонок. */
function copiedElements(model: BoardModel): BoardElement[] {
  const selected = withRegionContents(model.elements.getSnapshot(), selectedElements(model));
  return withChildren(model, withMindMapBranches(model.mindMaps.getSnapshot(), selected));
}

/** Карточки, скопированные без своей колонки. */
function looseCards(elements: readonly BoardElement[]): BoardElement[] {
  const ids = new Set(elements.map((element) => element.id));
  return elements.filter((element) => element.parentId !== null && !ids.has(element.parentId));
}

/** У карточки колонки вместо координат порядок: без колонки она ложится столбцом на её место. */
function laidOut(model: BoardModel, elements: readonly BoardElement[]): BoardElement[] {
  const snapshot = model.elements.getSnapshot();
  const bottoms = new Map<string, number>();
  const places = new Map<string, { x: number; y: number }>();
  for (const card of looseCards(elements).sort(compareInColumn)) {
    const column = card.parentId === null ? undefined : snapshot.get(card.parentId);
    if (column === undefined) continue;
    const y = bottoms.get(column.id) ?? column.y;
    places.set(card.id, { x: column.x, y });
    bottoms.set(column.id, y + card.height + COLUMN_GAP);
  }
  return elements.map((element) => ({ ...element, ...places.get(element.id) }));
}

export function copySelection(model: BoardModel): ClipboardContent | null {
  const { forest } = model.mindMaps.getSnapshot();
  return copyContent(laidOut(model, copiedElements(model)), model.richTextOf, forest);
}

/** Вырезание удаляет ровно то, что попало в копию: иначе вставка удвоила бы содержимое рамки. */
export function deleteCopied(model: BoardModel): void {
  const elementIds = copiedElements(model).map((element) => element.id);
  model.undo.batch(() => {
    deleteSelectedLines(model);
    if (elementIds.length > 0) model.run({ kind: 'deleteElements', elementIds });
  });
}

/** Порядок копий в колонке: каждая сразу за своим оригиналом. */
function copyOrders(model: BoardModel, cards: readonly BoardElement[]): Map<string, number> {
  const result = new Map<string, number>();
  const all = [...model.elements.getSnapshot().values()];
  for (const card of cards) {
    const siblings = all.filter((item) => item.parentId === card.parentId).sort(compareInColumn);
    const next = siblings[siblings.findIndex((item) => item.id === card.id) + 1];
    result.set(card.id, slotKeys(card.y, next?.y, 1)?.[0] ?? card.y);
  }
  return result;
}

/** Копия выделенного со сдвигом на шаг сетки, а у карточки колонки — следом за ней. */
export function duplicateSelection(model: BoardModel): void {
  const sources = copiedElements(model);
  const content = copySelection(model);
  if (content === null) return;
  const orders = copyOrders(model, looseCards(sources));
  const elements = content.payload.elements.map((element, index): NewElement => {
    const source = sources[index];
    const order = source === undefined ? undefined : orders.get(source.id);
    const columnId: ElementId | null = order === undefined ? null : (source?.parentId ?? null);
    // У карточки внутри скопированной колонки y — порядок: сдвиг его не меняет.
    const { type, width, height, color, tagIds, data } = element;
    const at =
      order === undefined
        ? { x: element.x + GRID_SIZE, y: element.y + GRID_SIZE }
        : { x: 0, y: order };
    return {
      type,
      placement: { ...at, width, height },
      color,
      tagIds,
      data,
      ...(columnId === null ? {} : { parentId: columnId }),
      ...(element.richText === undefined ? {} : { richText: element.richText }),
      ...(element.parentIndex === undefined ? {} : { parentIndex: element.parentIndex }),
      ...(element.mindMap === undefined ? {} : { mindMap: element.mindMap }),
    };
  });
  placeElements(model, elements, true);
}
