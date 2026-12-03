import type { Point } from '../../canvas';
import { ElementIdSchema, type BoardElement, type ElementId } from '../../core';
import {
  DRAWING_TYPE,
  addStroke,
  erasedChanges,
  hasVisibleStrokes,
  newDrawing,
  reachesDrawing,
  readDrawing,
  type DrawingPreview,
  type PendingErase,
} from '../../elements';
import { stopEditing } from './boardActions';
import { PEN_WIDTH_PX, type DrawMode } from './drawingState';
import type { BoardModel } from './model';

/** Действия карандаша и ластика (ADR 0015). */

/** Штрих, начатый так близко к рисунку (на экране), продолжает этот рисунок. */
const JOIN_MARGIN_PX = 40;

/** Включить карандаш или ластик (повторное нажатие того же — выключить). */
export function toggleDrawMode(model: BoardModel, mode: DrawMode): void {
  const current = model.drawing.getState().mode;
  stopEditing(model);
  model.drawing.setState({ mode: current === mode ? null : mode, lastDrawingId: null });
}

export function stopDrawing(model: BoardModel): boolean {
  if (model.drawing.getState().mode === null) return false;
  model.drawing.setState({ mode: null, stroke: null, eraser: null, lastDrawingId: null });
  return true;
}

/** Ластик показывает стёртое сразу: рисунок берёт участки отсюда до записи. */
export function drawingPreview(model: BoardModel): DrawingPreview {
  return {
    subscribe: (listener) => model.drawing.subscribe(listener),
    get: (elementId) => model.drawing.getState().eraser?.pending.get(elementId) ?? null,
  };
}

/** Живые рисунки верхнего уровня, которые можно менять. */
export function editableDrawings(model: BoardModel): { element: BoardElement; id: ElementId }[] {
  return [...model.elements.getSnapshot().values()]
    .filter((element) => element.deletedAt === null && element.parentId === null && !element.locked)
    .filter((element) => readDrawing(element) !== null)
    .sort((left, right) => right.z - left.z)
    .map((element) => ({ element, id: ElementIdSchema.parse(element.id) }));
}

/** Куда добавить штрих: рисунок этого сеанса или рисунок под началом штриха. */
function targetDrawing(model: BoardModel, start: Point, zoom: number) {
  const { lastDrawingId } = model.drawing.getState();
  const margin = JOIN_MARGIN_PX / zoom;
  const drawings = editableDrawings(model);
  const last = drawings.find(({ element }) => element.id === lastDrawingId);
  if (last !== undefined && reachesDrawing(last.element, start, margin)) return last;
  return drawings.find(({ element }) => reachesDrawing(element, start, 0)) ?? null;
}

/** Штрих — одной командой: в рисунок рядом или новым рисунком. */
export function commitStroke(model: BoardModel, points: readonly Point[], zoom: number): void {
  const first = points[0];
  if (first === undefined) return;
  const { color, width } = model.drawing.getState();
  const pen = { id: model.newId(), points, color, width: PEN_WIDTH_PX[width] / zoom };
  const target = targetDrawing(model, first, zoom);
  const data = target === null ? null : readDrawing(target.element);
  if (target !== null && data !== null) {
    const added = addStroke(target.element, data, pen);
    model.run({ kind: 'editElements', edits: [{ elementId: target.id, ...added }] });
    model.drawing.setState({ lastDrawingId: target.element.id });
    return;
  }
  const created = newDrawing(pen);
  const result = model.run({ kind: 'createElement', type: DRAWING_TYPE, ...created });
  model.drawing.setState({ lastDrawingId: result?.createdId ?? null });
}

/** Проход ластика — одной командой; рисунок, стёртый целиком, уходит в корзину. */
export function commitErase(model: BoardModel, pending: ReadonlyMap<string, PendingErase>): void {
  const edits = [];
  const deleteIds: ElementId[] = [];
  for (const { element, id } of editableDrawings(model)) {
    const found = pending.get(element.id);
    const data = readDrawing(element);
    if (found === undefined || data === null) continue;
    if (!hasVisibleStrokes(data, found)) deleteIds.push(id);
    else edits.push({ elementId: id, data: erasedChanges(found, model.newId) });
  }
  if (edits.length > 0 || deleteIds.length > 0)
    model.run({ kind: 'editElements', edits, deleteIds });
}
