import { EMPTY_SELECTION, containsPoint, type Point } from '../../canvas';
import type { BoardElement, ConnectionId, ElementId, Endpoint } from '../../core';
import { compareElementLayers } from '../../elements';
import { stopEditing } from './boardActions';
import type { GestureContext, HandlersPart } from './gestureContext';

/** Отпустили ближе этого к кружку и не на элементе — случайное касание, стрелки нет. */
const MIN_PULL_PX = 30;
/** Кружок стоит правее карточки (ElementFrame.module.css, .connector). */
const KNOB_OFFSET_PX = 48;

/** Верхний элемент верхнего уровня под точкой (кроме from). */
export function elementAt(
  context: GestureContext,
  point: Point,
  exceptId: string,
): ElementId | null {
  const elements = [...context.model.elements.getSnapshot().values()]
    .filter((element) => element.parentId === null && element.id !== exceptId)
    .sort(compareElementLayers)
    .reverse();
  const hit = elements.find((element) =>
    containsPoint(context.view.measure(element.id) ?? element, point),
  );
  return hit?.id ?? null;
}

/** Передумали: отпустили над исходной карточкой или там же, где взяли кружок. */
function isAborted(context: GestureContext, from: BoardElement, point: Point): boolean {
  const { zoom } = context.view.getCamera();
  const rect = context.view.measure(from.id) ?? from;
  const knob = { x: rect.x + rect.width + KNOB_OFFSET_PX / zoom, y: rect.y + rect.height / 2 };
  const pulled = Math.hypot(point.x - knob.x, point.y - knob.y) * zoom;
  return pulled < MIN_PULL_PX || containsPoint(rect, point);
}

/** Создаёт стрелку от элемента к элементу под точкой или к самой точке. */
function finishConnection(context: GestureContext, fromId: string, point: Point): void {
  const { model } = context;
  const from = model.elements.getSnapshot().get(fromId);
  if (from === undefined) return;
  const hoverId = elementAt(context, point, fromId);
  if (hoverId === null && isAborted(context, from, point)) return;
  const to: Endpoint =
    hoverId === null
      ? { kind: 'point', x: Math.round(point.x), y: Math.round(point.y) }
      : { kind: 'element', elementId: hoverId, side: 'auto' };
  const result = model.run({
    kind: 'createConnection',
    from: { kind: 'element', elementId: from.id, side: 'auto' },
    to,
    style: { lineStyle: 'curved', endMarker: 'arrow' },
  });
  if (result?.createdId !== undefined)
    model.interaction.setState({
      selection: EMPTY_SELECTION,
      connectionSelection: new Set([result.createdId as ConnectionId]), // id новой стрелки
    });
}

export function connectionHandlers(
  context: GestureContext,
): HandlersPart<'pressConnection' | 'startConnect' | 'updateConnect' | 'endConnect'> {
  const { model } = context;
  const { interaction } = model;
  return {
    pressConnection: (id) => {
      stopEditing(model);
      interaction.setState({ selection: EMPTY_SELECTION, connectionSelection: new Set([id]) });
    },
    startConnect: (fromId) => {
      stopEditing(model);
      const from = model.elements.getSnapshot().get(fromId);
      if (from === undefined) return;
      const to = { x: from.x + from.width, y: from.y + from.height / 2 };
      interaction.setState({ connecting: { from: fromId, to, hoverId: null } });
    },
    updateConnect: (point) => {
      const connecting = interaction.getState().connecting;
      if (connecting === null) return;
      const hoverId = elementAt(context, point, connecting.from);
      interaction.setState({ connecting: { ...connecting, to: point, hoverId } });
    },
    endConnect: (commit, point) => {
      const connecting = interaction.getState().connecting;
      interaction.setState({ connecting: null });
      if (commit && connecting !== null) finishConnection(context, connecting.from, point);
    },
  };
}
