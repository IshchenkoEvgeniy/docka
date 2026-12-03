import type { Point, Rect } from '../../canvas';
import type { DrawingFrame, ErasedRange, Stroke } from './schema';

/** Геометрия рисунка (ADR 0015): без React и Yjs, всё в координатах рисунка или мира. */

/** Участок точек [от, до] только для чтения: так его отдают и данные, и предпросмотр. */
export type Span = readonly [number, number];

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
const round = (value: number) => Math.round(value * 10) / 10;

export function pointAt(points: readonly number[], index: number): Point {
  return { x: points[index * 2] ?? 0, y: points[index * 2 + 1] ?? 0 };
}

export function pointCount(points: readonly number[]): number {
  return points.length / 2;
}

/** Мир → координаты рисунка: рамка элемента rect показывает прямоугольник frame. */
export function toDrawing(point: Point, rect: Rect, frame: DrawingFrame): Point {
  return {
    x: frame.x + ((point.x - rect.x) * frame.width) / rect.width,
    y: frame.y + ((point.y - rect.y) * frame.height) / rect.height,
  };
}

/** Сколько единиц рисунка в одной мировой (средний масштаб по осям). */
export function drawingScale(rect: Rect, frame: DrawingFrame): number {
  return (frame.width / rect.width + frame.height / rect.height) / 2;
}

/**
 * Точки штриха с шагом не больше step: близкие отбрасываются, длинные отрезки дополняются —
 * так ластик стирает кусок прямой, а не всю прямую целиком.
 */
export function resample(points: readonly Point[], step: number): Point[] {
  const first = points[0];
  if (first === undefined) return [];
  const result: Point[] = [first];
  let last = first;
  for (const point of points.slice(1)) {
    const length = distance(last, point);
    if (length < step / 2) continue;
    const parts = Math.ceil(length / step);
    for (let part = 1; part <= parts; part++) result.push(lerp(last, point, part / parts));
    last = point;
  }
  const end = points[points.length - 1];
  if (end !== undefined && end !== last && distance(end, last) > 0) result.push(end);
  return result;
}

/** Плоский массив для хранения, с шагом 0,1. */
export function flatten(points: readonly Point[]): number[] {
  return points.flatMap((point) => [round(point.x), round(point.y)]);
}

/** Рамка штриха с половиной толщины линии. */
export function strokeBounds(points: readonly number[], width: number): Rect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let index = 0; index < pointCount(points); index++) {
    const { x, y } = pointAt(points, index);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const pad = width / 2;
  return { x: minX - pad, y: minY - pad, width: maxX - minX + width, height: maxY - minY + width };
}

export function unionRect(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const right = Math.max(a.x + a.width, b.x + b.width);
  const bottom = Math.max(a.y + a.height, b.y + b.height);
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * Рисунок, расширенный до bounds (координаты рисунка): новый frame и новая рамка элемента
 * в том же масштабе — уже нарисованное остаётся на месте.
 */
export function grow(
  rect: Rect,
  frame: DrawingFrame,
  bounds: Rect,
): { frame: DrawingFrame; rect: Rect } {
  const next = unionRect(frame, bounds);
  const scaleX = frame.width / rect.width;
  const scaleY = frame.height / rect.height;
  return {
    frame: next,
    rect: {
      x: rect.x + (next.x - frame.x) / scaleX,
      y: rect.y + (next.y - frame.y) / scaleY,
      width: next.width / scaleX,
      height: next.height / scaleY,
    },
  };
}

/** Отметки стёртых точек штриха (с ещё не записанными участками extra). */
export function erasedMask(stroke: Stroke, extra: readonly Span[] = []): boolean[] {
  const mask = new Array<boolean>(pointCount(stroke.points)).fill(false);
  for (const [from, to] of [...Object.values(stroke.erased), ...extra])
    for (let index = Math.max(0, from); index <= Math.min(to, mask.length - 1); index++)
      mask[index] = true;
  return mask;
}

/** Подряд идущие индексы → диапазоны [от, до]. */
export function toRanges(indices: readonly number[]): ErasedRange[] {
  const ranges: ErasedRange[] = [];
  for (const index of [...indices].sort((a, b) => a - b)) {
    const last = ranges[ranges.length - 1];
    if (last !== undefined && index <= last[1] + 1) last[1] = Math.max(last[1], index);
    else ranges.push([index, index]);
  }
  return ranges;
}

/** Видимые куски штриха: диапазоны нестёртых точек. */
export function visibleRuns(stroke: Stroke, extra: readonly Span[] = []): ErasedRange[] {
  const mask = erasedMask(stroke, extra);
  return toRanges(mask.flatMap((erased, index) => (erased ? [] : [index])));
}

function distanceToSegment(point: Point, a: Point, b: Point): number {
  const length = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  if (length === 0) return distance(point, a);
  const t = ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / length;
  return distance(point, lerp(a, b, Math.min(1, Math.max(0, t))));
}

/**
 * Что стирает проход ластика: точки штриха ближе radius (плюс половина толщины линии) к пути
 * ластика path. Уже стёртые точки не повторяются.
 */
export function eraseRanges(
  stroke: Stroke,
  path: readonly Point[],
  radius: number,
  already: readonly Span[] = [],
): ErasedRange[] {
  const mask = erasedMask(stroke, already);
  const reach = radius + stroke.width / 2;
  const segments =
    path.length === 1 ? [[path[0], path[0]]] : path.slice(1).map((b, i) => [path[i], b]);
  const hits: number[] = [];
  for (let index = 0; index < mask.length; index++) {
    if (mask[index] === true) continue;
    const point = pointAt(stroke.points, index);
    const hit = segments.some(
      ([a, b]) => a !== undefined && b !== undefined && distanceToSegment(point, a, b) <= reach,
    );
    if (hit) hits.push(index);
  }
  return toRanges(hits);
}

/** SVG-путь куска штриха: квадратичные кривые через середины отрезков (сглаживание). */
export function pathData(points: readonly number[], [from, to]: Span): string {
  const start = pointAt(points, from);
  if (from === to)
    return `M${String(start.x)} ${String(start.y)}L${String(start.x)} ${String(start.y)}`;
  const parts = [`M${String(start.x)} ${String(start.y)}`];
  for (let index = from + 1; index < to; index++) {
    const point = pointAt(points, index);
    const next = pointAt(points, index + 1);
    const mid = { x: round((point.x + next.x) / 2), y: round((point.y + next.y) / 2) };
    parts.push(`Q${String(point.x)} ${String(point.y)} ${String(mid.x)} ${String(mid.y)}`);
  }
  const end = pointAt(points, to);
  parts.push(`L${String(end.x)} ${String(end.y)}`);
  return parts.join('');
}
