import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Point } from '../../canvas';
import type { ColorName } from '../../core';
import type { PendingErase } from '../../elements';

/** Карандаш и ластик (ADR 0015): эфемерное состояние инструмента, данные — только в Yjs. */

export type DrawMode = 'pen' | 'eraser';
export const PEN_WIDTHS = ['thin', 'medium', 'thick'] as const;
export type PenWidth = (typeof PEN_WIDTHS)[number];

/** Толщина линии на экране; в мир переводится по масштабу на момент штриха. */
export const PEN_WIDTH_PX: Readonly<Record<PenWidth, number>> = { thin: 2, medium: 4, thick: 8 };
/** Радиус ластика на экране. */
export const ERASER_RADIUS_PX = 12;

export interface DrawingToolState {
  /** null — карандаш выключен, жесты обычные. */
  readonly mode: DrawMode | null;
  readonly color: ColorName;
  readonly width: PenWidth;
  /** Идущий штрих карандаша в мире; null — штриха нет. */
  readonly stroke: readonly Point[] | null;
  /** Идущий проход ластика: последняя точка и найденные участки по рисункам. */
  readonly eraser: {
    readonly last: Point;
    readonly pending: ReadonlyMap<string, PendingErase>;
  } | null;
  /** Рисунок, который пополняет этот сеанс карандаша. */
  readonly lastDrawingId: string | null;
}

export function createDrawingTool(): StoreApi<DrawingToolState> {
  return createStore<DrawingToolState>(() => ({
    mode: null,
    color: 'default',
    width: 'medium',
    stroke: null,
    eraser: null,
    lastDrawingId: null,
  }));
}
