import type {
  BoardId,
  ColorName,
  ConnectionId,
  ElementId,
  Endpoint,
  RichNode,
  TagId,
} from '../model';
import type { BOARD_BACKGROUNDS, LegendStatus } from '../model/board';
import type { LINE_STYLES, MARKERS } from '../model/connection';
import type { DocumentCommand } from './documentCommands';
import type { EntityCommand } from './entityCommands';
import type { MindMapCommand } from './mindMapCommandTypes';
import type { ElementPlacement, NewElement } from './newElement';

/**
 * Команды — единственный способ менять данные (CLAUDE.md). Здесь — их описания,
 * без Yjs; выполняет их слой data в одной транзакции, одна команда = один шаг отмены.
 */

type Background = (typeof BOARD_BACKGROUNDS)[number];
type LineStyle = (typeof LINE_STYLES)[number];
type Marker = (typeof MARKERS)[number];

/** Команды документа проекта: дерево досок, теги, название, сущности, документы. */
export type ProjectCommand =
  | EntityCommand
  | DocumentCommand
  | { readonly kind: 'renameProject'; readonly name: string }
  | { readonly kind: 'createBoard'; readonly parentId: BoardId; readonly title: string }
  | {
      readonly kind: 'updateBoard';
      readonly boardId: BoardId;
      readonly changes: {
        readonly title?: string;
        readonly icon?: string | null;
        readonly color?: ColorName;
        readonly background?: Background;
        /** Отметки тегов: `{ id тега: true/false }` (ADR 0006). */
        readonly tags?: Readonly<Record<string, boolean>>;
        /** Статус секции карты развития (ADR 0017); null — снять статус. */
        readonly status?: LegendStatus | null;
        readonly foundation?: boolean;
      };
    }
  | { readonly kind: 'moveBoard'; readonly boardId: BoardId; readonly newParentId: BoardId }
  | { readonly kind: 'createTag'; readonly name: string; readonly color: ColorName }
  /** В корзину: доска и всё, что в ней. Корень проекта удалить нельзя. */
  | { readonly kind: 'deleteBoard'; readonly boardId: BoardId }
  /** Из корзины; если доска выше тоже удалена — восстановленная доска переносится в корень. */
  | { readonly kind: 'restoreBoard'; readonly boardId: BoardId }
  /** Тег удаляется сразу (без корзины); отменяется обычной отменой. */
  | { readonly kind: 'deleteTag'; readonly tagId: TagId }
  /** Переименование меняет и вложенные теги («баг» → «ошибка»: «баг/x» → «ошибка/x»). */
  | {
      readonly kind: 'updateTag';
      readonly tagId: TagId;
      readonly changes: { readonly name?: string; readonly color?: ColorName };
    }
  /** Слияние: ссылки на tagId читаются как ссылки на intoId (ADR 0006). */
  | { readonly kind: 'mergeTags'; readonly tagId: TagId; readonly intoId: TagId }
  /** «Удалить шаблон»: файл остаётся, шаблон скрывается во всех устройствах (ADR 0006). */
  | { readonly kind: 'removeTemplate'; readonly templateId: string };

export type { ElementPlacement, NewElement } from './newElement';

/** Команды документа доски: элементы и связи. */
export type BoardCommand =
  | MindMapCommand
  | ({ readonly kind: 'createElement' } & NewElement)
  /** Несколько элементов одним шагом отмены, в порядке наложения снизу вверх (вставка, дублирование). */
  | { readonly kind: 'createElements'; readonly elements: readonly NewElement[] }
  | {
      readonly kind: 'updateElement';
      readonly elementId: ElementId;
      readonly changes: {
        readonly color?: ColorName;
        readonly locked?: boolean;
        /** Отметки тегов: `{ id тега: true/false }` (ADR 0006). */
        readonly tags?: Readonly<Record<string, boolean>>;
        readonly parentId?: ElementId | null;
        /** Внешний ключ (ADR 0019): ИИ присваивает его элементам, созданным без ключа. */
        readonly key?: string;
        /** Меняются только перечисленные поля data, остальные сохраняются. */
        readonly data?: Readonly<Record<string, unknown>>;
      };
    }
  /** Одинаковая правка нескольких элементов одним шагом (закрепить выделенное, перекрасить). */
  | {
      readonly kind: 'updateElements';
      readonly elementIds: readonly ElementId[];
      readonly changes: {
        readonly color?: ColorName;
        readonly locked?: boolean;
        readonly tags?: Readonly<Record<string, boolean>>;
      };
    }
  /**
   * Правка data и рамки нескольких элементов одним шагом, по желанию — с отправкой части
   * в корзину (штрих и проход ластика, ADR 0015).
   */
  | {
      readonly kind: 'editElements';
      readonly edits: readonly {
        readonly elementId: ElementId;
        /** Меняются только перечисленные поля data, вложенные объекты — по полям. */
        readonly data?: Readonly<Record<string, unknown>>;
        readonly placement?: ElementPlacement;
      }[];
      readonly deleteIds?: readonly ElementId[];
    }
  | {
      readonly kind: 'moveElements';
      /** Свободные концы стрелок: вместе с элементами одной транзакцией. */
      readonly connections?: readonly {
        readonly connectionId: ConnectionId;
        readonly from: Endpoint;
        readonly to: Endpoint;
      }[];
      readonly moves: readonly {
        readonly elementId: ElementId;
        readonly x: number;
        readonly y: number;
        /** При совместном переносе со стрелками можно также вынуть карточку из колонки. */
        readonly parentId?: ElementId | null;
      }[];
    }
  /** Перенос с возможной сменой контейнера: положить в колонку или вынуть из неё. */
  | {
      readonly kind: 'placeElements';
      readonly placements: readonly {
        readonly elementId: ElementId;
        readonly x: number;
        readonly y: number;
        readonly parentId: ElementId | null;
      }[];
    }
  | {
      readonly kind: 'resizeElement';
      readonly elementId: ElementId;
      readonly placement: ElementPlacement;
    }
  | {
      readonly kind: 'reorderElements';
      readonly elementIds: readonly ElementId[];
      readonly to: 'front' | 'back';
    }
  /** В корзину вместе с содержимым колонок и привязанными стрелками. */
  | { readonly kind: 'deleteElements'; readonly elementIds: readonly ElementId[] }
  /** Из корзины вместе с тем, что было удалено вместе с ними. */
  | { readonly kind: 'restoreElements'; readonly elementIds: readonly ElementId[] }
  /** Абзацы в конец текста элемента (заметки секции от ИИ, ADR 0019); текста нет — создаётся. */
  | {
      readonly kind: 'appendText';
      readonly elementId: ElementId;
      readonly richText: readonly RichNode[];
    }
  | { readonly kind: 'deleteConnections'; readonly connectionIds: readonly ConnectionId[] }
  | { readonly kind: 'restoreConnections'; readonly connectionIds: readonly ConnectionId[] }
  | {
      readonly kind: 'createConnection';
      readonly from: Endpoint;
      readonly to: Endpoint;
      readonly style?: ConnectionStyle;
    }
  | {
      readonly kind: 'updateConnection';
      readonly connectionId: ConnectionId;
      readonly changes: ConnectionStyle & {
        readonly from?: Endpoint;
        readonly to?: Endpoint;
      };
    };

export interface ConnectionStyle {
  readonly label?: string;
  readonly color?: ColorName;
  readonly lineStyle?: LineStyle;
  readonly startMarker?: Marker;
  readonly endMarker?: Marker;
}

/** Что создала команда (id новой доски, элемента…), чтобы интерфейс мог его выделить. */
export interface CommandResult {
  readonly createdId?: string;
  /** Для команд, создающих несколько записей, — в том же порядке. */
  readonly createdIds?: readonly string[];
}
