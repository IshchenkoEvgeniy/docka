import { describe, expect, it } from 'vitest';
import type { BoardElement } from '../../core';
import type { MarkdownContext } from '../types';
import { definitionFor } from '../registry';
import { eraseRanges, grow, pathData, resample, toRanges, visibleRuns } from './geometry';
import { DrawingDataSchema, type Stroke } from './schema';
import {
  addStroke,
  erasedChanges,
  eraseDrawing,
  hasVisibleStrokes,
  newDrawing,
  readDrawing,
} from './strokes';

const line = (from: number, to: number, y = 0) => [
  { x: from, y },
  { x: to, y },
];
const stroke = (points: number[], erased: Stroke['erased'] = {}): Stroke => ({
  points,
  color: 'blue',
  width: 2,
  order: 0,
  erased,
});

describe('рисунок: геометрия', () => {
  it('точки прореживаются и дополняются до шага', () => {
    expect(resample(line(0, 10), 2).map((point) => point.x)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(
      resample(
        [
          { x: 0, y: 0 },
          { x: 0.5, y: 0 },
          { x: 3, y: 0 },
        ],
        2,
      ).length,
    ).toBe(3);
    expect(resample([{ x: 1, y: 1 }], 2)).toEqual([{ x: 1, y: 1 }]);
  });

  it('стёртые участки делят штрих на видимые куски; диапазоны склеиваются', () => {
    const points = [0, 0, 2, 0, 4, 0, 6, 0, 8, 0, 10, 0];
    expect(toRanges([4, 1, 2, 5])).toEqual([
      [1, 2],
      [4, 5],
    ]);
    expect(visibleRuns(stroke(points, { a: [2, 3] }))).toEqual([
      [0, 1],
      [4, 5],
    ]);
    expect(visibleRuns(stroke(points, { a: [0, 2] }), [[3, 5]])).toEqual([]);
  });

  it('ластик стирает только точки рядом с путём', () => {
    const points = [0, 0, 2, 0, 4, 0, 6, 0, 8, 0, 10, 0];
    expect(
      eraseRanges(
        stroke(points),
        [
          { x: 4, y: 5 },
          { x: 4, y: -5 },
        ],
        1,
      ),
    ).toEqual([[1, 3]]);
    expect(eraseRanges(stroke(points), [{ x: 4, y: 10 }], 1)).toEqual([]);
    expect(eraseRanges(stroke(points, { a: [2, 2] }), [{ x: 4, y: 0 }], 1)).toEqual([
      [1, 1],
      [3, 3],
    ]);
  });

  it('расширение рисунка сохраняет масштаб и положение нарисованного', () => {
    const rect = { x: 100, y: 100, width: 50, height: 50 };
    const frame = { x: 0, y: 0, width: 100, height: 100 };
    expect(grow(rect, frame, { x: -20, y: 0, width: 140, height: 50 })).toEqual({
      frame: { x: -20, y: 0, width: 140, height: 100 },
      rect: { x: 90, y: 100, width: 70, height: 50 },
    });
  });

  it('путь SVG: сглаживание и точка-клякса', () => {
    expect(pathData([0, 0, 2, 0, 4, 2], [0, 2])).toBe('M0 0Q2 0 3 1L4 2');
    expect(pathData([5, 5], [0, 0])).toBe('M5 5L5 5');
  });
});

describe('рисунок: штрихи и ластик', () => {
  const pen = { id: 's1', points: line(0, 20), color: 'red' as const, width: 4 };

  it('новый рисунок и штрих в уже масштабированный рисунок', () => {
    const created = newDrawing(pen);
    expect(DrawingDataSchema.safeParse(created.data).success).toBe(true);
    expect(created.placement).toEqual({ x: -2, y: -2, width: 24, height: 4 });
    const rect = { x: -2, y: -2, width: 48, height: 8 }; // рамку растянули вдвое
    const added = addStroke(rect, created.data, { ...pen, id: 's2', points: line(0, 60, 2) });
    const strokes = added.data.strokes as Record<string, Stroke>; // addStroke кладёт штрих сюда
    expect(strokes.s2?.width).toBe(2);
    expect(strokes.s2?.order).toBe(1);
    expect(added.placement.width).toBeGreaterThan(rect.width);
  });

  it('проход ластика копит участки, стирание всего — видимых штрихов нет', () => {
    const { data, placement } = newDrawing(pen);
    const first = eraseDrawing(placement, data, [{ x: 10, y: 0 }], 1);
    expect(first.s1?.length).toBe(1);
    expect(hasVisibleStrokes(data, first)).toBe(true);
    const all = eraseDrawing(placement, data, line(-5, 25), 3, first);
    expect(hasVisibleStrokes(data, all)).toBe(false);
    let id = 0;
    const changes = erasedChanges(first, () => `cut${String(++id)}`);
    expect(changes).toEqual({ strokes: { s1: { erased: { cut1: first.s1?.[0] } } } });
  });

  it('стирание с двух устройств сливается объединением', () => {
    const merged = stroke([0, 0, 2, 0, 4, 0, 6, 0], { pc: [0, 0], phone: [3, 3] });
    expect(visibleRuns(merged)).toEqual([[1, 2]]);
  });

  it('читается только свой тип; в Markdown и текст рисунок пустой', () => {
    const { data, placement } = newDrawing(pen);
    const element = { type: 'drawing', data, ...placement } as unknown as BoardElement; // нужны эти поля
    expect(readDrawing(element)).toEqual(data);
    expect(readDrawing({ ...element, type: 'note' })).toBeNull();
    const context = {} as MarkdownContext; // рисунку контекст не нужен
    expect(definitionFor('drawing').toMarkdown(element, null, context)).toBe('');
    expect(definitionFor('drawing').toPlainText(element, null)).toBe('');
  });
});
