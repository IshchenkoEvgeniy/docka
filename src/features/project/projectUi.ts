import { createStore, type StoreApi } from 'zustand/vanilla';
import type { BoardId } from '../../core';
import type { DocumentPanel } from '../documents';

/** Окна экрана проекта (эфемерное состояние интерфейса): теги, теги доски, поиск, шаблоны. */
export interface ProjectUiState {
  readonly tagManager: boolean;
  /** Доска, чьи теги правятся; null — окно закрыто. */
  readonly boardTags: BoardId | null;
  readonly search: boolean;
  /** Шаблоны: выбрать для новой доски или сохранить текущую. */
  readonly templates: 'pick' | 'save' | null;
  /** Библиотека документов (ADR 0014). */
  readonly documents: boolean;
  /** null включает боковую панель по умолчанию только на экране документа. */
  readonly documentsPinned: boolean | null;
  readonly documentLibraryCollapsed: boolean;
  readonly documentPanel: DocumentPanel;
  readonly documentLibraryWidth: number;
  readonly documentPanelWidth: number;
}

export type ProjectUi = StoreApi<ProjectUiState>;

export function createProjectUi(): ProjectUi {
  return createStore<ProjectUiState>(() => ({
    tagManager: false,
    boardTags: null,
    search: false,
    templates: null,
    documents: false,
    documentsPinned: null,
    documentLibraryCollapsed: false,
    documentPanel: null,
    documentLibraryWidth: 248,
    documentPanelWidth: 256,
  }));
}
