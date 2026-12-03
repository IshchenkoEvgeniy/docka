import { EMPTY_SELECTION, type Point } from '../../canvas';
import { eraseDrawing, readDrawing, type PendingErase } from '../../elements';
import { stopEditing } from './boardActions';
import { ERASER_RADIUS_PX } from './drawingState';
import { commitErase, commitStroke, editableDrawings } from './drawingTool';
import type { GestureContext, HandlersPart } from './gestureContext';
import type { BoardModel } from './model';

/** Ластик от точки from к to: новые участки по всем рисункам, которых он касается. */
function eraseAlong(
  model: BoardModel,
  from: Point,
  to: Point,
  radius: number,
  pending: ReadonlyMap<string, PendingErase>,
): ReadonlyMap<string, PendingErase> {
  const next = new Map(pending);
  const left = Math.min(from.x, to.x) - radius;
  const right = Math.max(from.x, to.x) + radius;
  const top = Math.min(from.y, to.y) - radius;
  const bottom = Math.max(from.y, to.y) + radius;
  for (const { element } of editableDrawings(model)) {
    const outside =
      element.x > right ||
      element.x + element.width < left ||
      element.y > bottom ||
      element.y + element.height < top;
    const data = outside ? null : readDrawing(element);
    if (data === null) continue;
    const found = eraseDrawing(element, data, [from, to], radius, next.get(element.id));
    if (Object.keys(found).length > 0) next.set(element.id, found);
  }
  return next;
}

/** Карандаш и ластик на холсте (ADR 0015): штрих пишется в Yjs на отпускании. */
export function drawingHandlers({
  model,
  view,
}: GestureContext): HandlersPart<'strokeMode' | 'startStroke' | 'updateStroke' | 'endStroke'> {
  const { drawing } = model;
  const radius = () => ERASER_RADIUS_PX / view.getCamera().zoom;
  const erase = (point: Point) => {
    const eraser = drawing.getState().eraser;
    const from = eraser?.last ?? point;
    const pending = eraseAlong(model, from, point, radius(), eraser?.pending ?? new Map());
    drawing.setState({ eraser: { last: point, pending } });
  };
  return {
    strokeMode: () => drawing.getState().mode !== null,
    startStroke: (point) => {
      stopEditing(model);
      model.interaction.setState({
        selection: EMPTY_SELECTION,
        connectionSelection: EMPTY_SELECTION,
      });
      if (drawing.getState().mode === 'pen') drawing.setState({ stroke: [point] });
      else erase(point);
    },
    updateStroke: (point) => {
      const { stroke } = drawing.getState();
      if (stroke !== null) drawing.setState({ stroke: [...stroke, point] });
      else erase(point);
    },
    endStroke: (commit) => {
      const { stroke, eraser } = drawing.getState();
      drawing.setState({ stroke: null, eraser: null });
      if (!commit) return;
      if (stroke !== null) commitStroke(model, stroke, view.getCamera().zoom);
      else if (eraser !== null) commitErase(model, eraser.pending);
    },
  };
}
