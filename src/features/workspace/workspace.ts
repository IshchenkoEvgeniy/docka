import { createStore, type StoreApi } from 'zustand/vanilla';
import type { BoardId, DeviceSettings, DocumentId, Favorite } from '../../core';
import { samePath, saveDeviceSettings, saveSharedInbox, type CameraMemory } from '../../data';
import type { AppServices, SharedItem } from './services';

/** Где пользователь сейчас: главный экран, настройки, доска или документ проекта. */
export type Route =
  | { readonly screen: 'home' }
  | { readonly screen: 'settings' }
  | {
      readonly screen: 'project';
      readonly folder: string;
      readonly boardId: BoardId | null;
      /** Открытый документ поверх доски (ADR 0014); null — документ не открыт. */
      readonly documentId?: DocumentId | null;
    };

export interface WorkspaceState {
  readonly settings: DeviceSettings;
  readonly route: Route;
  /** Экран, с которого открыли настройки: туда ведёт «Назад». */
  readonly previous: Route;
  /** Полученное через «Поделиться», ещё не положенное на доску. */
  readonly inbox: readonly SharedItem[];
}

export interface Workspace {
  readonly services: AppServices;
  /** Масштаб и позиция каждой доски на этом устройстве. */
  readonly cameras: CameraMemory;
  readonly store: StoreApi<WorkspaceState>;
  readonly updateSettings: (changes: Partial<Omit<DeviceSettings, 'version' | 'deviceId'>>) => void;
  /** Новая папка проектов; true — выбор записан на диск, можно перезапускаться. */
  readonly changeProjectsFolder: (folder: string | null) => Promise<boolean>;
  readonly openProject: (folder: string, boardId?: BoardId | null) => void;
  /** null — экран досок проекта. */
  readonly openBoard: (boardId: BoardId | null) => void;
  /** Документ проекта; null — вернуться к доске, с которой его открыли. */
  readonly openDocument: (documentId: DocumentId | null) => void;
  readonly goHome: () => void;
  readonly openSettings: () => void;
  /** Переход по истории (кнопка «Назад» телефона): без новой записи в историю. */
  readonly restoreRoute: (route: Route) => void;
  readonly addToInbox: (items: readonly SharedItem[]) => void;
  /** Забирает всё полученное (доска кладёт его на себя). */
  readonly takeInbox: () => readonly SharedItem[];
  readonly isFavorite: (folder: string, boardId: BoardId) => boolean;
  readonly toggleFavorite: (favorite: Favorite) => void;
  /** Запоминает проект вне папки проектов (полный путь), чтобы он был в списке. */
  readonly addProjectPath: (path: string) => void;
  /** Убирает такой проект из списка (файлы не трогает). */
  readonly removeProjectPath: (path: string) => void;
}

const sameFavorite = (a: Favorite, folder: string, boardId: BoardId) =>
  a.projectFolder === folder && a.boardId === boardId;

/** Добавляет доску в избранное или убирает, если она уже там. */
function toggled(favorites: readonly Favorite[], favorite: Favorite): Favorite[] {
  const matches = (item: Favorite) => sameFavorite(item, favorite.projectFolder, favorite.boardId);
  return favorites.some(matches)
    ? favorites.filter((item) => !matches(item))
    : [...favorites, favorite];
}

/** Переходы между экранами и «Поделиться» (полученное ждёт, пока его заберёт доска). */
function navigation(
  store: StoreApi<WorkspaceState>,
): Pick<
  Workspace,
  | 'openProject'
  | 'openBoard'
  | 'openDocument'
  | 'goHome'
  | 'openSettings'
  | 'restoreRoute'
  | 'addToInbox'
  | 'takeInbox'
> {
  return {
    openProject: (folder, boardId = null) => {
      store.setState({ route: { screen: 'project', folder, boardId } });
    },
    openBoard: (boardId) => {
      const { route } = store.getState();
      if (route.screen === 'project')
        store.setState({ route: { ...route, boardId, documentId: null } });
    },
    openDocument: (documentId) => {
      const { route } = store.getState();
      if (route.screen === 'project') store.setState({ route: { ...route, documentId } });
    },
    goHome: () => {
      store.setState({ route: { screen: 'home' } });
    },
    openSettings: () => {
      const { route, previous } = store.getState();
      store.setState({
        route: { screen: 'settings' },
        previous: route.screen === 'settings' ? previous : route,
      });
    },
    restoreRoute: (route) => {
      store.setState({ route });
    },
    addToInbox: (items) => {
      if (items.length > 0) store.setState({ inbox: [...store.getState().inbox, ...items] });
    },
    takeInbox: () => {
      const { inbox } = store.getState();
      if (inbox.length > 0) store.setState({ inbox: [] });
      return inbox;
    },
  };
}

/** Полученное лежит и на диске, пока доска его не заберёт. Записи идут по очереди. */
function keepInbox(store: StoreApi<WorkspaceState>, services: AppServices): void {
  let saving = Promise.resolve();
  store.subscribe(({ inbox }, previous) => {
    if (inbox === previous.inbox) return;
    saving = saving
      .then(() => saveSharedInbox(services.settingsFs, inbox))
      .catch((error: unknown) => {
        console.error('Полученное через «Поделиться» не сохранено', error);
      });
  });
}

/** Записи идут по очереди: последняя всегда побеждает. Результат — true, когда записано. */
function settingsWriter(store: StoreApi<WorkspaceState>, services: AppServices) {
  let saving = Promise.resolve(true);
  return (next: DeviceSettings): Promise<boolean> => {
    store.setState({ settings: next });
    saving = saving
      .then(() => saveDeviceSettings(services.settingsFs, next))
      .then(() => true)
      .catch((error: unknown) => {
        console.error('Настройки не сохранились', error);
        return false;
      });
    return saving;
  };
}

/** Состояние приложения на устройстве. Настройки сохраняются сразу после изменения. */
export function createWorkspace(
  services: AppServices,
  settings: DeviceSettings,
  cameras: CameraMemory,
  inbox: readonly SharedItem[] = [],
): Workspace {
  const store = createStore<WorkspaceState>(() => ({
    settings,
    route: { screen: 'home' },
    previous: { screen: 'home' },
    inbox,
  }));
  keepInbox(store, services);
  const save = settingsWriter(store, services);
  const current = () => store.getState().settings;
  return {
    services,
    cameras,
    store,
    updateSettings: (changes) => {
      void save({ ...current(), ...changes });
    },
    changeProjectsFolder: (projectsFolder) => save({ ...current(), projectsFolder }),
    ...navigation(store),
    isFavorite: (folder, boardId) =>
      current().favorites.some((favorite) => sameFavorite(favorite, folder, boardId)),
    toggleFavorite: (favorite) => {
      void save({ ...current(), favorites: toggled(current().favorites, favorite) });
    },
    addProjectPath: (path) => {
      const paths = current().projectPaths;
      if (!paths.some((known) => samePath(known, path)))
        void save({ ...current(), projectPaths: [...paths, path] });
    },
    removeProjectPath: (path) => {
      const settings = current();
      void save({
        ...settings,
        projectPaths: settings.projectPaths.filter((known) => !samePath(known, path)),
        favorites: settings.favorites.filter((favorite) => favorite.projectFolder !== path),
      });
    },
  };
}
