import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { createManualClock, createSequentialIdGenerator, type BoardId } from '../../core';
import { readDrawing } from '../../elements';
import { toggleDrawMode, stopDrawing } from './drawingTool';
import { createGestureHandlers } from './gestureHandlers';
import { createBoardModel } from './model';

function setup() {
  const environment = { clock: createManualClock(1), ids: createSequentialIdGenerator('el') };
  const model = createBoardModel(new Y.Doc(), 'board-0001' as BoardId, environment); // корректный id
  const handlers = createGestureHandlers(model, {
    getCamera: () => ({ offsetX: 0, offsetY: 0, zoom: 1 }),
    getVisibleRect: () => null,
    measure: () => null,
    openMenu: () => undefined,
  });
  const drag = (points: readonly [number, number][]) => {
    const [first, ...rest] = points;
    if (first === undefined) return;
    handlers.startStroke({ x: first[0], y: first[1] });
    for (const [x, y] of rest) handlers.updateStroke({ x, y });
    handlers.endStroke(true);
  };
  const drawings = () =>
    [...model.elements.getSnapshot().values()].filter(
      (element) => element.deletedAt === null && readDrawing(element) !== null,
    );
  const strokesOfFirst = () => {
    const first = drawings()[0];
    const data = first === undefined ? null : readDrawing(first);
    if (data === null) throw new Error('рисунка нет');
    return Object.values(data.strokes);
  };
  return { model, handlers, drag, drawings, strokesOfFirst };
}

describe('рисование на доске', () => {
  it('без карандаша штриха нет; с карандашом — рисунок, следующий штрих рядом — в него же', () => {
    const { model, handlers, drag, drawings, strokesOfFirst } = setup();
    expect(handlers.strokeMode()).toBe(false);
    toggleDrawMode(model, 'pen');
    expect(handlers.strokeMode()).toBe(true);
    drag([
      [0, 0],
      [100, 0],
    ]);
    drag([
      [110, 10],
      [110, 80],
    ]);
    expect(drawings()).toHaveLength(1);
    expect(strokesOfFirst()).toHaveLength(2);
    expect(drawings()[0]?.height).toBeGreaterThan(70);
    drag([
      [1000, 1000],
      [1100, 1000],
    ]);
    expect(drawings()).toHaveLength(2);
  });

  it('ластик стирает часть штриха одним шагом отмены, а стёртый целиком рисунок — в корзину', () => {
    const { model, drag, drawings, strokesOfFirst } = setup();
    toggleDrawMode(model, 'pen');
    drag([
      [0, 0],
      [200, 0],
    ]);
    toggleDrawMode(model, 'eraser');
    drag([
      [100, -30],
      [100, 30],
    ]);
    expect(Object.keys(strokesOfFirst()[0]?.erased ?? {})).toHaveLength(1);
    model.undo.undo();
    expect(Object.keys(strokesOfFirst()[0]?.erased ?? {})).toHaveLength(0);
    drag([
      [-20, 0],
      [220, 0],
    ]);
    expect(drawings()).toHaveLength(0);
    expect(stopDrawing(model)).toBe(true);
    expect(stopDrawing(model)).toBe(false);
  });
});
