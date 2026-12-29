import { useMemo, type ComponentType } from 'react';
import type { BoardId } from '../../core';
import type { AssetStore } from '../../data';
import type { BoardDirectory, DocumentBlockProps, DocumentDirectory } from '../../elements';
import type { BoardFeed, BoardHost, ClipboardPayload } from '../board';
import type { ProjectEntitiesSession } from '../entities';
import type { Workspace } from '../workspace';
import type { ProjectTags } from '../tags';
import type { ProjectActions } from './projectActions';
import type { FocusFeed } from './focusFeed';
import type { ProjectUi } from './projectUi';
import { createLinkedBoardPreview } from './linkedBoardPreview';
import { createBoardReader } from './boardReader';
import { buildProjectMarkdown } from './projectMarkdown';
import type { PreviewSource } from './BoardPreview';
import { mergeFeeds } from './mergeFeeds';

/** Документы для доски: карточки, переход и «На доску» (ADR 0014). Должны быть стабильны. */
export interface DocumentsHost {
  readonly directory: DocumentDirectory;
  readonly placements: BoardFeed<ClipboardPayload>;
  readonly open: (documentId: string) => void;
  readonly DocumentBlock: ComponentType<DocumentBlockProps>;
  /** «Собрать доску в документ»: новый документ из Markdown доски и переход к нему. */
  readonly collect: (boardId: BoardId) => void;
}

interface HostParts {
  readonly previewSource: PreviewSource;
  readonly documents: DocumentsHost;
  readonly assets: AssetStore | null;
  readonly directory: BoardDirectory;
  readonly workspace: Workspace;
  readonly actions: ProjectActions;
  readonly currentId: BoardId;
  readonly session: ProjectEntitiesSession;
  readonly renameBoard: (boardId: BoardId) => void;
  readonly openAsset: ((asset: string, mime: string) => Promise<void>) | null;
  readonly tags: ProjectTags;
  readonly ui: ProjectUi;
  readonly focus: FocusFeed;
}

/** Документы для доски: карточки, переход, редактор блока, «Собрать доску в документ». */
function documentParts(documents: DocumentsHost, currentId: BoardId) {
  return {
    documents: documents.directory,
    openDocument: documents.open,
    DocumentBlock: documents.DocumentBlock,
    collectToDocument: () => {
      documents.collect(currentId);
    },
  };
}

/** «Поделиться»: открытая доска забирает полученное себе. */
function workspaceInbox(workspace: Workspace): BoardHost['inbox'] {
  return {
    take: workspace.takeInbox,
    subscribe: (listener) => workspace.store.subscribe(listener),
  };
}

/** Окна проекта, которые открывает доска: теги, теги доски, поиск. */
function projectWindows(ui: ProjectUi, currentId: BoardId, workspace: Workspace) {
  return {
    saveFile: workspace.services.saveFile,
    saveFolder: workspace.services.saveFolder,
    readClipboard: workspace.services.readClipboard,
    writeClipboard: workspace.services.writeClipboard,
    openTagManager: () => {
      ui.setState({ tagManager: true });
    },
    editBoardTags: () => {
      ui.setState({ boardTags: currentId });
    },
    openSearch: () => {
      ui.setState({ search: true });
    },
    saveAsTemplate: () => {
      ui.setState({ templates: 'save' });
    },
  };
}

/** Правки досок с холста: фон текущей доски, статус секции у доски карточки (ADR 0017). */
function boardChanges(
  actions: ProjectActions,
  currentId: BoardId,
): Pick<BoardHost, 'setBackground' | 'markSection'> {
  return {
    setBackground: (background) => {
      actions.run({ kind: 'updateBoard', boardId: currentId, changes: { background } });
    },
    markSection: (boardId, changes) => {
      actions.run({ kind: 'updateBoard', boardId, changes });
    },
  };
}

/** Другие доски проекта: превью на карточках, вложенные доски в PDF, весь проект в Markdown. */
function useOtherBoards(source: PreviewSource) {
  return useMemo(
    () => ({
      BoardPreview: createLinkedBoardPreview(source),
      readBoard: createBoardReader(source.project),
      exportProject: () => buildProjectMarkdown(source.project, source.assets),
    }),
    [source],
  );
}

/** Что доска получает от проекта: файлы, доски, сущности, «Поделиться», «На доску». */
export function useProjectHost(parts: HostParts): BoardHost {
  const { assets, directory, workspace, actions, currentId, session, renameBoard, openAsset } =
    parts;
  const { tags, ui, focus, documents } = parts;
  const { BoardPreview, readBoard, exportProject } = useOtherBoards(parts.previewSource);
  return useMemo<BoardHost>(
    () => ({
      BoardPreview,
      readBoard,
      exportProject,
      assets,
      boards: directory,
      ...documentParts(documents, currentId),
      openBoard: workspace.openBoard,
      openEntity: session.ui.openEntity,
      entities: session.board,
      placements: mergeFeeds([session.ui.placements, documents.placements]),
      createBoard: () => actions.createChildBoard(currentId),
      renameBoard,
      ...boardChanges(actions, currentId),
      tags,
      ...projectWindows(ui, currentId, workspace),
      focus,
      network: workspace.services.network,
      openAsset,
      openUrl: workspace.services.openUrl,
      inbox: workspaceInbox(workspace),
    }),
    [
      assets,
      directory,
      workspace,
      actions,
      currentId,
      session,
      renameBoard,
      openAsset,
      tags,
      ui,
      focus,
      BoardPreview,
      readBoard,
      exportProject,
      documents,
    ],
  );
}
