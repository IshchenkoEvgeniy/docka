import type { ReactNode } from 'react';
import { useStore } from 'zustand';
import {
  BoardIdSchema,
  DocumentIdSchema,
  type Board,
  type BoardId,
  type DocumentId,
} from '../../core';
import {
  DocumentOverlays,
  DocumentScreen,
  EntityDocumentLinks,
  type DocumentNavigation,
  type DocumentsSession,
} from '../documents';
import type { AssetStore } from '../../data';
import type { Workspace } from '../workspace';
import type { ProjectUi } from './projectUi';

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
}

export interface ProjectDocuments {
  readonly openLibrary: () => void;
  /** Переход к документу (и разделу), доске или сущности — для ссылок и поиска. */
  readonly navigate: DocumentNavigation;
  /** Библиотека и сообщения поверх доски. */
  readonly overlays: ReactNode;
  /** Экран открытого документа вместо доски; null — документ не открыт. */
  readonly screen: ReactNode;
  /** Раздел «В документах» окна сущности. */
  readonly entityLinks: (entityId: string) => ReactNode;
}

/** Документы на экране проекта (ADR 0014): библиотека поверх доски и экран документа. */
export function useProjectDocuments(input: ProjectDocumentsInput): ProjectDocuments {
  const { documents, documentId, ui, workspace } = input;
  const libraryOpen = useStore(ui, (state) => state.documents);
  const openLibrary = (): void => {
    ui.setState({ documents: true });
  };
  const openDocument = (id: DocumentId): void => {
    ui.setState({ documents: false });
    workspace.openDocument(id);
  };
  // id приходят из целей ссылок — проверяются схемой, а не приводятся.
  const navigate: DocumentNavigation = {
    openDocument: (id, heading) => {
      const parsed = DocumentIdSchema.safeParse(id);
      if (!parsed.success) return;
      if (heading !== null) documents.setAnchor({ documentId: parsed.data, heading });
      openDocument(parsed.data);
    },
    openBoard: (id) => {
      const parsed = BoardIdSchema.safeParse(id);
      if (parsed.success) input.openBoard(parsed.data);
    },
    openEntity: input.openEntity,
  };
  const overlays = (
    <DocumentOverlays
      session={documents}
      libraryOpen={libraryOpen}
      onOpen={openDocument}
      onCloseLibrary={() => {
        ui.setState({ documents: false });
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
  return { openLibrary, navigate, overlays, screen, entityLinks };
}
