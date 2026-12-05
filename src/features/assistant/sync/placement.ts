import type { ElementPlacement } from '../../../core';

/**
 * Где поставить новый элемент карты (ADR 0019): над соседом по ветке (карта растёт снизу
 * вверх); место занято другой веткой того же соседа — правее, через просвет под рамки тем;
 * без соседа — общим столбцом справа от всего содержимого. Уже стоящие элементы не двигаются.
 */
export const SECTION_GAP = 40;
/** Просвет между столбцами веток: в него помещаются две рамки тем с отступами. */
const BRANCH_GAP = 120;
const COLUMN_GAP = 120;
const MAX_TRIES = 500;
const SIDE_TRIES = 20;

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Placer {
  readonly above: (near: Rect, size: Size) => ElementPlacement;
  readonly inNewColumn: (size: Size) => ElementPlacement;
}

/** occupied — рамки занятых мест (без зон-рамок: в них новые секции как раз и ставятся). */
export function createPlacer(occupied: readonly Rect[]): Placer {
  const taken: Rect[] = [...occupied];
  const free = (rect: Rect) => !taken.some((other) => overlaps(rect, other));
  /** Общий столбец продолжается, пока новые элементы без соседа идут подряд. */
  let column: { x: number; y: number } | null = null;
  const take = (rect: ElementPlacement, keepColumn: boolean) => {
    taken.push(rect);
    if (!keepColumn) column = null;
    return rect;
  };
  const newColumn = () => {
    if (taken.length === 0) return { x: 0, y: 0 };
    const right = Math.max(...taken.map((rect) => rect.x + rect.width));
    return { x: right + COLUMN_GAP, y: Math.min(...taken.map((rect) => rect.y)) };
  };
  return {
    above: (near, size) => {
      const y = near.y - size.height - SECTION_GAP;
      for (let side = 0; side < SIDE_TRIES; side += 1) {
        const rect = { x: near.x + side * (size.width + BRANCH_GAP), y, ...size };
        if (free(rect)) return take(rect, false);
      }
      let rect = { x: near.x, y, ...size };
      for (let tries = 0; tries < MAX_TRIES && !free(rect); tries += 1)
        rect = { ...rect, y: rect.y - size.height - SECTION_GAP };
      return take(rect, false);
    },
    inNewColumn: (size) => {
      const start = column ?? newColumn();
      let rect = { x: start.x, y: start.y, ...size };
      for (let tries = 0; tries < MAX_TRIES && !free(rect); tries += 1)
        rect = { ...rect, y: rect.y + size.height + SECTION_GAP };
      column = { x: rect.x, y: rect.y + size.height + SECTION_GAP };
      return take(rect, true);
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
