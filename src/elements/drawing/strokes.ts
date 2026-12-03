import type { Point, Rect } from '../../canvas';
import type { BoardElement, ColorName, ElementPlacement } from '../../core';
import {
  drawingScale,
  eraseRanges,
  flatten,
  grow,
  resample,
  strokeBounds,
  toDrawing,
  visibleRuns,
  type Span,
} from './geometry';
import { DrawingDataSchema, type DrawingData, type Stroke } from './schema';

/** Операции рисунка для сценария доски (ADR 0015); id новых штрихов и участков даёт вызывающий. */

export const DRAWING_TYPE = 'drawing';

/** Новые стёртые участки по штрихам одного рисунка. */
export type PendingErase = Readonly<Record<string, readonly Span[]>>;

/** Данные рисунка или null — это не рисунок (или данные битые). */
export function readDrawing(element: BoardElement): DrawingData | null {
  if (element.type !== DRAWING_TYPE) return null;
  const parsed = DrawingDataSchema.safeParse(element.data);
  return parsed.success ? parsed.data : null;
}

/** Шаг точек: не больше толщины линии, но не мельче 2 единиц. */
const stepFor = (width: number) => Math.max(2, width);

export interface PenStroke {
  readonly id: string;
  /** Точки в мире. */
  readonly points: readonly Point[];
  readonly color: ColorName;
  /** Толщина в мировых единицах. */
  readonly width: number;
}

function makeStroke(points: readonly Point[], pen: PenStroke, width: number, order: number) {
  const stroke: Stroke = {
    points: flatten(resample(points, stepFor(width))),
    color: pen.color,
    width,
    order,
    erased: {},
  };
  // Одна точка (касание) — точка-клякса: путь из двух одинаковых точек.
  return stroke.points.length === 2
    ? { ...stroke, points: [...stroke.points, ...stroke.points] }
    : stroke;
}

/** Новый рисунок из одного штриха: пространство рисунка совпадает с миром. */
export function newDrawing(pen: PenStroke): { data: DrawingData; placement: ElementPlacement } {
  const stroke = makeStroke(pen.points, pen, pen.width, 0);
  const bounds = strokeBounds(stroke.points, pen.width);
  return { data: { frame: bounds, strokes: { [pen.id]: stroke } }, placement: bounds };
}

/** Штрих в существующий рисунок: правка data (только новый штрих и frame) и новая рамка. */
export function addStroke(
  rect: Rect,
  data: DrawingData,
  pen: PenStroke,
): { data: Readonly<Record<string, unknown>>; placement: ElementPlacement } {
  const scale = drawingScale(rect, data.frame);
  const points = pen.points.map((point) => toDrawing(point, rect, data.frame));
  const order = Math.max(-1, ...Object.values(data.strokes).map((stroke) => stroke.order)) + 1;
  const stroke = makeStroke(points, pen, pen.width * scale, order);
  const grown = grow(rect, data.frame, strokeBounds(stroke.points, stroke.width));
  return { data: { frame: grown.frame, strokes: { [pen.id]: stroke } }, placement: grown.rect };
}

/**
 * Проход ластика по рисунку: path и radius — в мире. Возвращает только новые участки,
 * добавленные к уже найденным за этот проход (pending).
 */
export function eraseDrawing(
  rect: Rect,
  data: DrawingData,
  path: readonly Point[],
  radius: number,
  pending: PendingErase = {},
): PendingErase {
  const local = path.map((point) => toDrawing(point, rect, data.frame));
  const scaled = radius * drawingScale(rect, data.frame);
  const result: Record<string, readonly Span[]> = { ...pending };
  for (const [id, stroke] of Object.entries(data.strokes)) {
    const before = pending[id] ?? [];
    const found = eraseRanges(stroke, local, scaled, before);
    if (found.length > 0) result[id] = [...before, ...found];
  }
  return result;
}

/** Остались ли видимые точки после стирания. */
export function hasVisibleStrokes(data: DrawingData, pending: PendingErase = {}): boolean {
  return Object.entries(data.strokes).some(
    ([id, stroke]) => visibleRuns(stroke, pending[id] ?? []).length > 0,
  );
}

/** Правка data: новые участки erased под свежими id (newId — генератор id проекта). */
export function erasedChanges(
  pending: PendingErase,
  newId: () => string,
): Readonly<Record<string, unknown>> {
  const strokes: Record<string, unknown> = {};
  for (const [id, ranges] of Object.entries(pending))
    strokes[id] = { erased: Object.fromEntries(ranges.map((range) => [newId(), range])) };
  return { strokes };
}

/** Рисунок, к которому присоединится штрих, начатый в точке: рамка с запасом. */
export function reachesDrawing(rect: Rect, point: Point, margin: number): boolean {
  return (
    point.x >= rect.x - margin &&
    point.x <= rect.x + rect.width + margin &&
    point.y >= rect.y - margin &&
    point.y <= rect.y + rect.height + margin
  );
}
