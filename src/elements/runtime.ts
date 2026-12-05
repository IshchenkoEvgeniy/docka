import { createContext, useContext, type ComponentType } from 'react';
import type * as Y from 'yjs';
import type { BoardElement, BoardId, LegendStatus, RichNode } from '../core';
import type { AssetStore, BoardElementsStore } from '../data';

/**
 * Что элементам нужно от открытой доски: текст в Yjs, отмена, завершение правки,
 * измеренная высота. Даёт сценарий доски (features/board) через контекст.
 */
export interface ElementRuntime {
  /** Проект подставляет миниатюру; внутри самих миниатюр её нет, чтобы избежать рекурсии. */
  readonly BoardPreview?: ComponentType<LinkedBoardPreviewProps>;
  readonly openBoard?: (boardId: BoardId) => void;
  /** Открыть окно элемента (activate = 'panel'), например кнопкой на плашке секции. */
  readonly openPanel?: (elementId: string) => void;
  /** Статичное представление для экспорта; медиа показывают подписанную карточку без плеера. */
  readonly exporting?: boolean;
  /** Текст элемента или null (старая заметка, где был только data.text). */
  readonly textOf: (elementId: string) => Y.XmlFragment | null;
  /** Текст для редактирования; если его нет — создаётся из initial. */
  readonly ensureText: (elementId: string, initial: readonly RichNode[]) => Y.XmlFragment | null;
  readonly stopEditing: () => void;
  readonly undo: () => void;
  readonly redo: () => void;
  /** Файлы проекта (картинки); null — доска без проекта. */
  readonly assets: AssetStore | null;
  readonly boards: BoardDirectory | null;
  /** Документы проекта для карточек документов (ADR 0014); null — доска без проекта. */
  readonly documents: DocumentDirectory | null;
  readonly openDocument?: (documentId: string) => void;
  /** Блок документа с живым просмотром и правкой; без него карточка показывает начало текста. */
  readonly DocumentBlock?: ComponentType<DocumentBlockProps>;
  /** Все элементы доски (колонке — чтобы найти свои карточки). */
  readonly elements: Pick<BoardElementsStore, 'subscribe' | 'getSnapshot'>;
  /** Карточка внутри контейнера: выделение, перетаскивание и правка — как на доске. */
  readonly ChildView: ComponentType<{ readonly element: BoardElement }>;
  /** Изменить поля data элемента (свернуть колонку, отметить пункт). */
  readonly updateData: (elementId: string, changes: Readonly<Record<string, unknown>>) => void;
  /** Файл проекта — системной программой; null — нельзя (браузер, нет проекта). */
  readonly openAsset: ((asset: string, mime: string) => void) | null;
  /** Ссылка — в браузере системы. */
  readonly openUrl: (url: string) => void;
  /** Дополнить данные из сети заново (кнопка «Обновить превью»). */
  readonly refresh: (elementId: string) => void;
  /** Высота содержимого изменилась (растёт текст): доска решает, записать ли её. */
  readonly reportHeight: (elementId: string, height: number) => void;
  /** Ещё не записанный проход ластика по рисункам (ADR 0015); нет — стирания не идёт. */
  readonly drawingPreview?: DrawingPreview;
}

/** Стёртые, но ещё не записанные участки: штрих → диапазоны точек [от, до]. */
export interface DrawingPreview {
  readonly subscribe: (listener: () => void) => () => void;
  readonly get: (
    elementId: string,
  ) => Readonly<Record<string, readonly (readonly [number, number])[]>> | null;
}

export interface LinkedBoardPreviewProps {
  readonly boardId: BoardId;
  readonly onCount: (count: number) => void;
  readonly eager?: boolean;
}

/** Доска для карточки доски: название, удалена ли, статус секции карты развития (ADR 0017). */
export interface BoardEntry {
  readonly title: string;
  readonly deleted: boolean;
  readonly status: LegendStatus | null;
  readonly foundation: boolean;
}

/** Доски проекта для карточек досок. */
export interface BoardDirectory {
  readonly subscribe: (listener: () => void) => () => void;
  readonly get: (boardId: string) => BoardEntry | null;
}

/** Что карточке блока нужно от редактора документа (его даёт проект, ADR 0014). */
export interface DocumentBlockProps {
  readonly documentId: string;
  readonly blockId: string;
  readonly view: string;
  /** Идёт правка в карточке. */
  readonly editing: boolean;
  readonly onStopEditing: () => void;
}

/** Документ для карточки на доске: название, начало текста, удалён ли. */
export interface DocumentEntry {
  readonly title: string;
  /** Начало текста простым текстом; null — текст ещё читается. */
  readonly excerpt: string | null;
  readonly deleted: boolean;
}

/** Документы проекта для карточек документов: обновляются при правке названия и текста. */
export interface DocumentDirectory {
  readonly subscribe: (listener: () => void) => () => void;
  readonly get: (documentId: string) => DocumentEntry | null;
}

export const ElementRuntimeContext = createContext<ElementRuntime | null>(null);

export function useElementRuntime(): ElementRuntime {
  const runtime = useContext(ElementRuntimeContext);
  if (runtime === null) throw new Error('Элемент показан вне доски (нет ElementRuntimeContext)');
  return runtime;
}
