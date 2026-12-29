import type * as Y from 'yjs';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { createInteractionStore, type InteractionStore, type Point } from '../../canvas';
import type {
  BoardCommand,
  BoardId,
  CommandEnvironment,
  CommandResult,
  NewElement,
  RichNode,
} from '../../core';
import {
  combineUndoHistories,
  createBoardConnectionsStore,
  createBoardElementsStore,
  createUndoHistory,
  executeBoardCommand,
  fragmentToRich,
  textOf,
  type BoardConnectionsStore,
  type BoardElementsStore,
  type CombinedUndoHistory,
} from '../../data';
import { TEXT_EDIT_ORIGIN } from '../../elements';
import { NO_HOST, type BoardHost } from './host';
import { createMindMapView, type MindMapView } from './mindMapView';
import { createDrawingTool, type DrawingToolState } from './drawingState';

/** Настройки работы с доской (эфемерные; в настройки приложения переедут на этапе 3). */
export interface BoardSettings {
  readonly gridSnap: boolean;
  /** Фильтр-подсветка по имени тега (с вложенными); null — без фильтра. */
  readonly tagFilter: string | null;
  /** Поиск по доске (Ctrl+F); null — строка поиска закрыта. */
  readonly find: string | null;
  /** Фокус на ветке майнд-карты: остальное приглушено; null — без фокуса. */
  readonly mindMapFocus: string | null;
  /** Узел, от которого открыта панель «Структура»; null — панель закрыта. */
  readonly mindMapOutline: string | null;
}

export interface BoardNotice {
  readonly message: string | null;
}

/** Окно поверх доски: цвет, подпись стрелки, фон доски. */
export type BoardDialog =
  | { readonly kind: 'elementColor' }
  | { readonly kind: 'connectionColor'; readonly connectionId: string }
  | { readonly kind: 'label'; readonly connectionId: string }
  | { readonly kind: 'background' }
  /** Теги выделенных элементов. */
  | { readonly kind: 'tags' }
  /** Адрес новой ссылки; at — куда положить карточку. */
  | { readonly kind: 'link'; readonly at: Point }
  /** Вставка элементов-ссылок на сущности: ссылка на те же или независимые копии. */
  | { readonly kind: 'references'; readonly elements: readonly NewElement[] }
  /** Удаление узлов майнд-карты с ветками: с ветками или только узлы. */
  | { readonly kind: 'mindMapDelete'; readonly elementIds: readonly string[] }
  /** Комментарий к элементу (подпись картинки). */
  | { readonly kind: 'comment'; readonly elementId: string }
  /** Название арки майнд-карты: новая вокруг веток или переименование. */
  | {
      readonly kind: 'mindMapArc';
      readonly elementIds: readonly string[];
      readonly rename: boolean;
    };

/** Поверх доски: картинка на весь экран или окно настройки. */
export interface BoardOverlay {
  readonly viewingId: string | null;
  /** Окно элемента сбоку от карты (ADR 0018). */
  readonly panelId: string | null;
  readonly dialog: BoardDialog | null;
}

/** Всё, что нужно сценариям доски: данные, отмена, выделение, настройки, сообщения. */
export interface BoardModel {
  readonly doc: Y.Doc;
  readonly boardId: BoardId;
  readonly host: BoardHost;
  readonly overlay: StoreApi<BoardOverlay>;
  /** Видимые элементы: без веток, скрытых сворачиванием майнд-карты. */
  readonly elements: BoardElementsStore;
  /** Карты доски по всем элементам (дерево, скрытое) — для линий ветвей и кнопок. */
  readonly mindMaps: MindMapView['maps'];
  readonly connections: BoardConnectionsStore;
  /** batch — несколько команд разных документов одним шагом отмены. */
  readonly undo: CombinedUndoHistory;
  readonly interaction: InteractionStore;
  readonly settings: StoreApi<BoardSettings>;
  /** Карандаш и ластик: режим, цвет, идущий штрих (ADR 0015). */
  readonly drawing: StoreApi<DrawingToolState>;
  /** Новый id (штрихи, стёртые участки) — тем же генератором, что команды. */
  readonly newId: () => string;
  readonly notice: StoreApi<BoardNotice>;
  /** Выполняет команду; при ошибке показывает сообщение и возвращает null. */
  readonly run: (command: BoardCommand) => CommandResult | null;
  readonly showNotice: (message: string) => void;
  /** Текущее время по часам команд (для записей вне команд, например превью ссылки). */
  readonly now: () => number;
  /** Текст элемента в нейтральном виде или null (нет текста в Yjs). */
  readonly richTextOf: (elementId: string) => RichNode[] | null;
  /**
   * Элементы, которые только что создали или растянули на этом устройстве: их измеренную
   * высоту можно записать. Чужие правки не перемеряются — иначе устройства с разными
   * шрифтами бесконечно переписывали бы высоту друг за другом.
   */
  readonly markForMeasure: (elementIds: Iterable<string>) => void;
  readonly shouldMeasure: (elementId: string) => boolean;
  readonly destroy: () => void;
}

const MEASURE_WINDOW_MS = 3000;

const NOTICE_MS = 4000;

/** Сообщение внизу экрана, которое само скрывается. */
function createNotices() {
  const notice = createStore<BoardNotice>(() => ({ message: null }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const showNotice = (message: string): void => {
    clearTimeout(timer);
    notice.setState({ message });
    timer = setTimeout(() => {
      notice.setState({ message: null });
    }, NOTICE_MS);
  };
  return {
    notice,
    showNotice,
    stopNotices: () => {
      clearTimeout(timer);
    },
  };
}

/** Какие элементы можно перемерить: правятся сейчас или только что созданы/растянуты здесь. */
function createMeasureTracker(
  interaction: InteractionStore,
): Pick<BoardModel, 'markForMeasure' | 'shouldMeasure'> {
  const measureUntil = new Map<string, number>();
  return {
    markForMeasure: (elementIds) => {
      const until = Date.now() + MEASURE_WINDOW_MS;
      for (const id of elementIds) measureUntil.set(id, until);
    },
    shouldMeasure: (elementId) =>
      interaction.getState().editingId === elementId ||
      (measureUntil.get(elementId) ?? 0) > Date.now(),
  };
}

/** Выделение не должно ссылаться на удалённое (отмена, корзина, правка с другого устройства). */
function pruneSelection(
  elements: BoardElementsStore,
  interaction: InteractionStore,
  isLine: (id: string) => boolean,
): void {
  const { selection, connectionSelection } = interaction.getState();
  const lines = [...connectionSelection].filter(isLine);
  if (lines.length !== connectionSelection.size)
    interaction.setState({ connectionSelection: new Set(lines) });
  const snapshot = elements.getSnapshot();
  const kept = [...selection].filter((id) => snapshot.has(id));
  if (kept.length !== selection.size) interaction.setState({ selection: new Set(kept) });
}

function keepSelectionValid(
  elements: BoardElementsStore,
  connections: Pick<BoardModel['connections'], 'getSnapshot' | 'subscribe'>,
  maps: MindMapView['maps'],
  interaction: InteractionStore,
): () => void {
  /** Стрелка или линия ветви (её id — узел, у которого есть родитель). */
  const isLine = (id: string): boolean =>
    connections.getSnapshot().has(id) ||
    typeof maps.getSnapshot().forest.nodes.get(id)?.parentId === 'string';
  const prune = (): void => {
    pruneSelection(elements, interaction, isLine);
  };
  const stops = [elements.subscribe(prune), connections.subscribe(prune)];
  return () => {
    stops.forEach((stop) => {
      stop();
    });
  };
}

/** Колонки, в которых лежат элементы: после удаления карточки колонка становится ниже. */
function parentsOf(elements: BoardElementsStore, ids: readonly string[]): string[] {
  const snapshot = elements.getSnapshot();
  return ids.flatMap((id) => snapshot.get(id)?.parentId ?? []);
}

/** Отмена меняет текст и состав колонок: у затронутых карточек высота измеряется заново. */
function measuredUndo(
  undo: CombinedUndoHistory,
  elements: BoardElementsStore,
  mark: BoardModel['markForMeasure'],
): CombinedUndoHistory {
  const measured = (step: () => boolean) => (): boolean => {
    const before = elements.getSnapshot();
    const done = step();
    const after = elements.getSnapshot();
    const changed = [...new Set([...before.keys(), ...after.keys()])].filter(
      (id) => before.get(id) !== after.get(id),
    );
    mark(changed.flatMap((id) => [id, (after.get(id) ?? before.get(id))?.parentId ?? id]));
    return done;
  };
  return { ...undo, undo: measured(undo.undo), redo: measured(undo.redo) };
}

/** История доски; правки сущностей с этой доски отменяются той же историей (ADR 0004). */
function boardHistory(doc: Y.Doc, host: BoardHost) {
  const boardUndo = createUndoHistory(doc, ['elements', 'connections'], {
    mergeOrigins: [TEXT_EDIT_ORIGIN],
  });
  const projectUndo = host.entities?.history;
  const undo = combineUndoHistories(
    projectUndo === undefined ? [boardUndo] : [boardUndo, projectUndo],
  );
  return {
    undo,
    destroyHistory: () => {
      undo.destroy();
      boardUndo.destroy();
    },
  };
}

const INITIAL_SETTINGS: BoardSettings = {
  gridSnap: false,
  tagFilter: null,
  find: null,
  mindMapFocus: null,
  mindMapOutline: null,
};

/** Часы и id — те же, что у команд (в тестах предсказуемые); текст элементов из Yjs. */
function documentParts(
  doc: Y.Doc,
  environment: CommandEnvironment,
): Pick<BoardModel, 'now' | 'newId' | 'richTextOf'> {
  return {
    now: () => environment.clock.now(),
    newId: () => environment.ids.next(),
    richTextOf: (elementId) => {
      const fragment = textOf(doc, elementId);
      return fragment === null ? null : fragmentToRich(fragment);
    },
  };
}

export function createBoardModel(
  doc: Y.Doc,
  boardId: BoardId,
  environment: CommandEnvironment,
  host: BoardHost = NO_HOST,
): BoardModel {
  const { visible: elements, maps } = createMindMapView(createBoardElementsStore(doc));
  const connections = createBoardConnectionsStore(doc);
  const { undo, destroyHistory } = boardHistory(doc, host);
  const interaction = createInteractionStore();
  const measure = createMeasureTracker(interaction);
  const settings = createStore<BoardSettings>(() => INITIAL_SETTINGS);
  const { notice, showNotice, stopNotices } = createNotices();
  const unsubscribe = keepSelectionValid(elements, connections, maps, interaction);
  return {
    doc,
    boardId,
    host,
    overlay: createStore<BoardOverlay>(() => ({ viewingId: null, panelId: null, dialog: null })),
    elements,
    mindMaps: maps,
    connections,
    undo: measuredUndo(undo, elements, measure.markForMeasure),
    interaction,
    settings,
    drawing: createDrawingTool(),
    notice,
    showNotice,
    ...documentParts(doc, environment),
    run: (command) => {
      const columns =
        command.kind === 'deleteElements' ? parentsOf(elements, command.elementIds) : [];
      const result = executeBoardCommand(doc, boardId, command, environment);
      if (result.ok) {
        measure.markForMeasure(columns);
        return result.value;
      }
      showNotice(result.error);
      return null;
    },
    ...measure,
    destroy: () => {
      stopNotices();
      unsubscribe();
      destroyHistory();
      elements.destroy();
      connections.destroy();
    },
  };
}
