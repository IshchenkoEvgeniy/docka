import type { ElementPlacement } from '../../../core';

/**
 * Где поставить новый элемент карты (ADR 0019): над соседом по ветке (карта растёт снизу
 * вверх), а если место занято — ещё выше; без соседа — столбцом справа от всего содержимого.
 * Уже стоящие элементы не двигаются никогда.
 */
export const SECTION_GAP = 40;
const COLUMN_GAP = 120;
const MAX_TRIES = 500;

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

export interface Placer {
  readonly above: (near: Rect, size: { width: number; height: number }) => ElementPlacement;
  readonly inNewColumn: (size: { width: number; height: number }) => ElementPlacement;
}

/** occupied — рамки занятых мест (без зон-рамок: в них новые секции как раз и ставятся). */
export function createPlacer(occupied: readonly Rect[]): Placer {
  const taken: Rect[] = [...occupied];
  const right = taken.reduce((max, rect) => Math.max(max, rect.x + rect.width), 0);
  const top = taken.reduce((min, rect) => Math.min(min, rect.y), Infinity);
  const column = { x: taken.length === 0 ? 0 : right + COLUMN_GAP, y: top === Infinity ? 0 : top };
  const free = (rect: Rect) => !taken.some((other) => overlaps(rect, other));
  const take = (rect: ElementPlacement) => {
    taken.push(rect);
    return rect;
  };
  return {
    above: (near, size) => {
      const step = size.height + SECTION_GAP;
      let rect = { x: near.x, y: near.y - step, ...size };
      for (let tries = 0; tries < MAX_TRIES && !free(rect); tries += 1)
        rect = { ...rect, y: rect.y - step };
      return take(rect);
    },
    inNewColumn: (size) => {
      let rect = { x: column.x, y: column.y, ...size };
      for (let tries = 0; tries < MAX_TRIES && !free(rect); tries += 1)
        rect = { ...rect, y: rect.y + size.height + SECTION_GAP };
      column.y = rect.y + size.height + SECTION_GAP;
      return take(rect);
    },
  };
}

/** Рамка вокруг прямоугольников: отступ по бокам и место под заголовок сверху. */
export function frameAround(rects: readonly Rect[], padding: number, head: number): Rect | null {
  if (rects.length === 0) return null;
  const left = Math.min(...rects.map((rect) => rect.x)) - padding;
  const top = Math.min(...rects.map((rect) => rect.y)) - head;
  const right = Math.max(...rects.map((rect) => rect.x + rect.width)) + padding;
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.height)) + padding;
  return { x: left, y: top, width: right - left, height: bottom - top };
}
