import type { Point, Rect } from './geometry';
import type { PointerKind } from './panZoomController';
import type { ResizeHandle, ResizeModifiers } from './resize';

/** Типы жестов холста: что приходит в контроллер и что он вызывает. */

export type PointerTarget =
  | { readonly kind: 'background' }
  | { readonly kind: 'element'; readonly id: string }
  | { readonly kind: 'handle'; readonly id: string; readonly handle: ResizeHandle }
  /** Линия: стрелка между элементами или ветвь майнд-карты (id дочернего узла). */
  | { readonly kind: 'connection'; readonly id: string }
  /** Кружок у выделенного элемента: потянуть — провести стрелку. */
  | { readonly kind: 'connector'; readonly id: string };

export interface GesturePointerInput {
  readonly id: number;
  readonly kind: PointerKind;
  readonly button: number;
  /** Точка в координатах вьюпорта (CSS-пиксели). */
  readonly point: Point;
  readonly target: PointerTarget;
  /** Shift (или Ctrl/Cmd) — добавить к выделению. */
  readonly additive: boolean;
}

/** Смещения и прямоугольники — в мировых координатах. */
export interface GestureHandlers {
  readonly pressElement: (id: string, additive: boolean) => void;
  /** Отпускание без перетаскивания: двойной клик мышью или касание пальцем — повод начать правку. */
  readonly releaseElement: (id: string, kind: ReleaseKind) => void;
  readonly clickBackground: () => void;
  /** Двойной щелчок мышью по пустому месту; point — в мировых координатах. */
  readonly doubleClickBackground: (point: Point) => void;
  /** false — двигать нечего (например, всё закреплено). */
  readonly startMove: () => boolean;
  /** free — зажат Alt: без прилипания к соседям и сетке. */
  readonly updateMove: (delta: Point, free?: boolean) => void;
  readonly endMove: (commit: boolean) => void;
  readonly startResize: (id: string, handle: ResizeHandle) => boolean;
  readonly updateResize: (delta: Point, modifiers?: ResizeModifiers) => void;
  readonly endResize: (commit: boolean) => void;
  readonly updateMarquee: (rect: Rect, additive: boolean) => void;
  readonly endMarquee: (commit: boolean) => void;
  /** Долгое нажатие пальцем; screen — точка во вьюпорте. */
  readonly openMenu: (target: PointerTarget, screen: Point) => void;
  readonly pressConnection: (id: string) => void;
  /** Начало стрелки от элемента; point — где сейчас указатель (мир). */
  readonly startConnect: (fromId: string) => void;
  readonly updateConnect: (point: Point) => void;
  readonly endConnect: (commit: boolean, point: Point) => void;
  /** Включён карандаш или ластик: нажатие ведёт штрих вместо выделения и переноса. */
  readonly strokeMode: () => boolean;
  /** Точки штриха — в мировых координатах. */
  readonly startStroke: (point: Point) => void;
  readonly updateStroke: (point: Point) => void;
  readonly endStroke: (commit: boolean) => void;
}

export type ReleaseKind = 'click' | 'doubleClick' | 'tap';
