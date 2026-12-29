import type { ComponentType } from 'react';
import type {
  BoardBackground,
  BoardId,
  LegendStatus,
  ClipboardReader,
  ClipboardWriter,
  FileSaver,
  FolderSaver,
  Network,
} from '../../core';
import type { AssetStore, UndoHistory } from '../../data';
import type {
  BoardDirectory,
  LinkedBoardPreviewProps,
  DocumentBlockProps,
  DocumentDirectory,
} from '../../elements';
import type { ProjectTags } from '../tags';
import type { SharedItem } from '../workspace';
import type { ClipboardPayload } from './clipboard';
import type { BoardReader, MarkdownFolder } from '../export';

/** Статус секции карты развития и отметка «основа» у доски (ADR 0017). */
export interface SectionChanges {
  readonly status?: LegendStatus | null;
  readonly foundation?: boolean;
}

/** Поступающее на доску извне (общий вид для «Поделиться» и «На доску» из библиотеки). */
export interface BoardFeed<T> {
  readonly take: () => readonly T[];
  readonly subscribe: (listener: () => void) => () => void;
}

/** Сущности проекта, на которые ссылаются элементы доски (ADR 0004). */
export interface BoardEntities {
  readonly exists: (entityId: string) => boolean;
  /** Независимая копия; null — не удалось. */
  readonly duplicate: (entityId: string) => string | null;
  /** История отмены правок сущностей: на доске она общая с историей доски. */
  readonly history: UndoHistory;
  readonly openLibrary: () => void;
}

/**
 * Что доске нужно от проекта: файлы проекта (картинки) и переход в другую доску.
 * Без проекта (тесты, замер) всё это может отсутствовать.
 */
export interface BoardHost {
  readonly readClipboard: ClipboardReader | null;
  readonly writeClipboard: ClipboardWriter | null;
  readonly BoardPreview?: ComponentType<LinkedBoardPreviewProps>;
  readonly saveFile: FileSaver | null;
  /** Экспорт в Markdown папкой; null — нельзя. */
  readonly saveFolder: FolderSaver | null;
  readonly assets: AssetStore | null;
  readonly boards: BoardDirectory | null;
  /** Документы проекта для карточек документов (ADR 0014). */
  readonly documents: DocumentDirectory | null;
  readonly openBoard: (boardId: BoardId) => void;
  readonly openEntity: (entityId: string) => void;
  readonly openDocument: (documentId: string) => void;
  /** Редактор блока документа для карточек блоков. */
  readonly DocumentBlock?: ComponentType<DocumentBlockProps>;
  readonly entities: BoardEntities | null;
  /** Элементы, отправленные на доску из библиотеки (телефон: «На доску»). */
  readonly placements: BoardFeed<ClipboardPayload> | null;
  /** Новая доска внутри текущей; null — нельзя (нет проекта). */
  readonly createBoard: () => BoardId | null;
  /** Предложить название только что созданной доски. */
  readonly renameBoard: (boardId: BoardId) => void;
  readonly setBackground: (background: BoardBackground) => void;
  /** Статус секции у доски карточки; null — доска без проекта. */
  readonly markSection: ((boardId: BoardId, changes: SectionChanges) => void) | null;
  /** Сеть для превью ссылок; null — недоступна. */
  readonly network: Network | null;
  /** Файл проекта — системной программой; null — нельзя. */
  readonly openAsset: ((asset: string, mime: string) => Promise<void>) | null;
  readonly openUrl: (url: string) => Promise<void>;
  /** Теги проекта; null — доска без проекта. */
  readonly tags: ProjectTags | null;
  readonly openTagManager: () => void;
  /** Теги самой доски (окно выбора тегов проекта). */
  readonly editBoardTags: () => void;
  /** «Собрать доску в документ» (ADR 0014); null — без проекта. */
  readonly collectToDocument: (() => void) | null;
  /** «Сохранить доску как шаблон». */
  readonly saveAsTemplate: () => void;
  /** Окно поиска по проекту (Ctrl+K). */
  readonly openSearch: () => void;
  /** Элемент, к которому перейти после открытия доски (результат поиска). */
  readonly focus: {
    readonly take: (boardId: string) => string | null;
    readonly subscribe: (listener: () => void) => () => void;
  } | null;
  /** Полученное через «Поделиться»: открытая доска забирает его себе. */
  readonly inbox: BoardFeed<SharedItem> | null;
  /** Другая доска проекта (вложенные доски в PDF); null — без проекта. */
  readonly readBoard: BoardReader | null;
  /** Весь проект папкой Markdown (шаг 7.3б); null — без проекта. */
  readonly exportProject: (() => Promise<MarkdownFolder>) | null;
}

export const NO_HOST: BoardHost = {
  readClipboard: null,
  writeClipboard: null,
  saveFile: null,
  saveFolder: null,
  assets: null,
  boards: null,
  documents: null,
  openBoard: () => undefined,
  openEntity: () => undefined,
  openDocument: () => undefined,
  collectToDocument: null,
  entities: null,
  placements: null,
  createBoard: () => null,
  renameBoard: () => undefined,
  setBackground: () => undefined,
  markSection: null,
  network: null,
  openAsset: null,
  openUrl: () => Promise.resolve(),
  openSearch: () => undefined,
  saveAsTemplate: () => undefined,
  focus: null,
  tags: null,
  openTagManager: () => undefined,
  editBoardTags: () => undefined,
  inbox: null,
  readBoard: null,
  exportProject: null,
};
