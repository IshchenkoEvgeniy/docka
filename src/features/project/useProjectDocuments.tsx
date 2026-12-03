import { useMemo, useRef, type ReactNode } from 'react';
import { useStore } from 'zustand';
import {
  BoardIdSchema,
  DocumentIdSchema,
  type Board,
  type BoardId,
  type DocumentId,
} from '../../core';
import type { AssetStore } from '../../data';
import {
  DocumentOverlays,
  DocumentScreen,
  EntityDocumentLinks,
  createDocumentBlock,
  createDocumentWithText,
  storeDocumentFile,
  type DocumentNavigation,
  type DocumentsSession,
} from '../documents';
import type { Workspace } from '../workspace';
import { t } from '../../i18n';
import { collectBoard } from './collectBoard';
import type { ProjectUi } from './projectUi';
import type { DocumentsHost } from './useProjectHost';

interface ProjectDocumentsInput {
  readonly documents: DocumentsSession;
  readonly documentId: DocumentId | null;
  readonly boards: readonly Board[];
  readonly ui: ProjectUi;
  readonly workspace: Workspace;
  readonly openBoard: (boardId: BoardId) => void;
  readonly openEntity: (entityId: string) => void;
  readonly assets: AssetStore | null;
  readonly openAsset: ((asset: string, mime: string) => Promise<void>) | null;
  /** «На доску» доступно, когда открыта доска (а не экран досок или документ). */
  readonly canPlace: boolean;
  /** Доска, куда уходит «Блок на доску» с экрана документа. */
  readonly returnBoardId: BoardId;
}

export interface ProjectDocuments {
  readonly openLibrary: () => void;
  /** Переход к документу (и разделу), доске или сущности — для ссылок и поиска. Стабилен. */
  readonly navigate: DocumentNavigation;
  /** Документы для доски: карточки, переход, «На доску». Стабилен — доска не перестраивается. */
  readonly host: DocumentsHost;
  /** Библиотека и сообщения поверх доски. */
  readonly overlays: ReactNode;
  /** Экран открытого документа вместо доски; null — документ не открыт. */
  readonly screen: ReactNode;
  /** Раздел «В документах» окна сущности. */
  readonly entityLinks: (entityId: string) => ReactNode;
}

/** Переходы читают свежие данные через ссылку, поэтому объект не меняется между отрисовками. */
function useStableNavigation(input: ProjectDocumentsInput) {
  const latest = useRef(input);
  latest.current = input;
  return useMemo(() => {
    const openDocument = (id: DocumentId): void => {
      latest.current.ui.setState({ documents: false });
      latest.current.workspace.openDocument(id);
    };
    // id приходят из целей ссылок и карточек — проверяются схемой, а не приводятся.
    const navigate: DocumentNavigation = {
      openDocument: (id, heading) => {
        const parsed = DocumentIdSchema.safeParse(id);
        if (!parsed.success) return;
        if (heading !== null)
          latest.current.documents.setAnchor({ documentId: parsed.data, heading });
        openDocument(parsed.data);
      },
      openBoard: (id) => {
        const parsed = BoardIdSchema.safeParse(id);
        if (parsed.success) latest.current.openBoard(parsed.data);
      },
      openEntity: (id) => {
        latest.current.openEntity(id);
      },
    };
    return { openDocument, navigate };
  }, []);
}

/** Документы на экране проекта (ADR 0014): библиотека поверх доски и экран документа. */
export function useProjectDocuments(input: ProjectDocumentsInput): ProjectDocuments {
  const { documents, documentId, ui, workspace } = input;
  const libraryOpen = useStore(ui, (state) => state.documents);
  const { openDocument, navigate } = useStableNavigation(input);
  const latestSession = useRef(documents);
  latestSession.current = documents;
  const host = useMemo<DocumentsHost>(
    () => ({
      directory: documents.directory,
      placements: documents.placements.feed,
      open: (id) => {
        navigate.openDocument(id, null);
      },
      DocumentBlock: createDocumentBlock({
        session: () => latestSession.current,
        navigate: () => navigate,
      }),
      collect: (boardId) => {
        const session = latestSession.current;
        collectBoard(session.project, boardId)
          .then(({ title, markdown }) => createDocumentWithText(session, title, markdown))
          .then(
            (id) => {
              if (id !== null) navigate.openDocument(id, null);
            },
            (error: unknown) => {
              console.error('Доска не собрана в документ', error);
              session.notify(t('documents.collectFailed', { error: String(error) }));
            },
          );
      },
    }),
    [documents.directory, documents.placements, navigate],
  );
  const openLibrary = (): void => {
    ui.setState({ documents: true });
  };
  const overlays = (
    <DocumentOverlays
      session={documents}
      libraryOpen={libraryOpen}
      onOpen={openDocument}
      onPlace={input.canPlace ? documents.placements.place : null}
      onCloseLibrary={() => {
        ui.setState({ documents: false });
      }}
      io={{
        assets: input.assets,
        saveFile: workspace.services.saveFile,
        saveFolder: workspace.services.saveFolder,
        storeFile: (file) =>
          storeDocumentFile(input.assets, file, (message) => {
            documents.notify(message);
          }),
      }}
    />
  );
  const screen =
    documentId === null ? null : (
      <DocumentScreen
        documentId={documentId}
        session={documents}
        boards={input.boards}
        navigate={navigate}
        assets={input.assets}
        openAsset={input.openAsset}
        onBack={() => {
          workspace.openDocument(null);
        }}
        onLibrary={openLibrary}
        placeBlock={(blockId) => {
          documents.placements.place(documentId, blockId);
          navigate.openBoard(input.returnBoardId);
        }}
        spread={(blockIds) => {
          documents.placements.placeGrid(documentId, blockIds);
          navigate.openBoard(input.returnBoardId);
        }}
      />
    );
  const entityLinks = (entityId: string) => (
    <EntityDocumentLinks
      entityId={entityId}
      session={documents}
      boards={input.boards}
      onOpen={openDocument}
    />
  );
  return { openLibrary, navigate, host, overlays, screen, entityLinks };
}
