import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { useStore } from 'zustand';
import {
  BoardIdSchema,
  DocumentIdSchema,
  folderLookup,
  isDocumentInTrash,
  type Board,
  type BoardId,
  type DocumentId,
} from '../../core';
import type { AssetStore } from '../../data';
import {
  DocumentOverlays,
  DocumentPanelDivider,
  DocumentScreen,
  DocumentTabs,
  EntityDocumentLinks,
  createDocumentBlock,
  createDocumentWithText,
  storeDocumentFile,
  type DocumentNavigation,
  type DocumentPositions,
  type DocumentsSession,
} from '../documents';
import type { Workspace } from '../workspace';
import { t } from '../../i18n';
import { collectBoard } from './collectBoard';
import type { ProjectUi } from './projectUi';
import type { DocumentsHost } from './useProjectHost';
import styles from './Project.module.css';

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
  readonly sidebar: ReactNode;
  /** Экран открытого документа вместо доски; null — документ не открыт. */
  readonly screen: ReactNode;
  /** Раздел «В документах» окна сущности. */
  readonly entityLinks: (entityId: string) => ReactNode;
}

/** Переходы читают свежие данные через ссылку, поэтому объект не меняется между отрисовками. */
function useStableNavigation(input: ProjectDocumentsInput, openTab: (id: DocumentId) => void) {
  const latest = useRef(input);
  latest.current = input;
  return useMemo(() => {
    const openDocument = (id: DocumentId): void => {
      openTab(id);
      latest.current.ui.setState({ documents: false });
      latest.current.workspace.openDocument(id);
    };
    // id приходят из целей ссылок и карточек — проверяются схемой, а не приводятся.
    const navigate: DocumentNavigation = {
      openDocument: (id, heading, headingIndex = 0) => {
        const parsed = DocumentIdSchema.safeParse(id);
        if (!parsed.success) return;
        if (heading !== null)
          latest.current.documents.setAnchor({
            documentId: parsed.data,
            heading,
            index: headingIndex,
          });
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
  }, [openTab]);
}

const WIDE_LIBRARY = '(min-width: 900px)';

function subscribeWidth(listener: () => void) {
  const query = window.matchMedia(WIDE_LIBRARY);
  query.addEventListener('change', listener);
  return () => {
    query.removeEventListener('change', listener);
  };
}

function hasSidebarRoom(): boolean {
  return window.matchMedia(WIDE_LIBRARY).matches;
}

/** Документы на экране проекта (ADR 0014): библиотека поверх доски и экран документа. */
export function useProjectDocuments(input: ProjectDocumentsInput): ProjectDocuments {
  const { documents, documentId, ui, workspace } = input;
  const libraryOpen = useStore(ui, (state) => state.documents);
  const pinPreference = useStore(ui, (state) => state.documentsPinned);
  const collapsed = useStore(ui, (state) => state.documentLibraryCollapsed);
  const documentPanel = useStore(ui, (state) => state.documentPanel);
  const libraryWidth = useStore(ui, (state) => state.documentLibraryWidth);
  const panelWidth = useStore(ui, (state) => state.documentPanelWidth);
  const wide = useSyncExternalStore(subscribeWidth, hasSidebarRoom);
  const libraryPinned = pinPreference ?? documentId !== null;
  const docked = wide && libraryPinned && (libraryOpen || (documentId !== null && !collapsed));
  const libraryVisible = libraryOpen || docked;
  const [tabIds, setTabIds] = useState<readonly DocumentId[]>([]);
  const [positions] = useState<DocumentPositions>(() => new Map());
  const openTab = useCallback((id: DocumentId) => {
    setTabIds((tabs) => (tabs.includes(id) ? tabs : [...tabs, id]));
  }, []);
  useEffect(() => {
    if (documentId !== null) openTab(documentId);
  }, [documentId, openTab]);
  const { openDocument, navigate } = useStableNavigation(input, openTab);
  const tabs = useMemo(() => {
    const ids =
      documentId === null || tabIds.includes(documentId) ? tabIds : [...tabIds, documentId];
    const byId = new Map(documents.library.documents.map((document) => [document.id, document]));
    const folders = folderLookup(documents.library.folders);
    return ids.flatMap((id) => {
      const document = byId.get(id);
      return document === undefined || isDocumentInTrash(document, folders) ? [] : [document];
    });
  }, [documentId, tabIds, documents.library]);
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
    ui.setState({
      documents: documentId === null || !wide || !libraryPinned,
      documentLibraryCollapsed: false,
    });
  };
  const closeLibrary = (): void => {
    ui.setState({ documents: false, documentLibraryCollapsed: docked || collapsed });
  };
  const closeTab = (id: DocumentId): void => {
    setTabIds((current) => current.filter((tab) => tab !== id));
    if (id !== documentId) return;
    const index = tabs.findIndex((document) => document.id === id);
    const next = tabs[index + 1] ?? tabs[index - 1];
    if (next === undefined) workspace.openDocument(null);
    else openDocument(next.id);
  };
  const shelf = (
    <DocumentOverlays
      session={documents}
      libraryOpen={libraryVisible}
      docked={docked}
      active={documentId}
      toggleDock={
        wide
          ? () => {
              ui.setState({
                documentsPinned: !libraryPinned,
                documents: true,
                documentLibraryCollapsed: false,
              });
            }
          : null
      }
      onOpen={openDocument}
      onPlace={input.canPlace ? documents.placements.place : null}
      onCloseLibrary={closeLibrary}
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
        tabs={
          <DocumentTabs
            documents={tabs}
            active={documentId}
            onOpen={openDocument}
            onClose={closeTab}
          />
        }
        session={documents}
        boards={input.boards}
        navigate={navigate}
        assets={input.assets}
        openAsset={input.openAsset}
        positions={positions}
        panel={documentPanel}
        panelWidth={panelWidth}
        onPanelResize={(documentPanelWidth) => {
          ui.setState({ documentPanelWidth });
        }}
        setPanel={(panel) => {
          ui.setState({ documentPanel: panel });
        }}
        onBack={() => {
          workspace.openDocument(null);
        }}
        onLibrary={openLibrary}
        libraryVisible={libraryVisible}
        onToggleLibrary={libraryVisible ? closeLibrary : openLibrary}
        onSearch={() => {
          ui.setState({ search: true });
        }}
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
  return {
    openLibrary,
    navigate,
    host,
    overlays: docked ? null : shelf,
    sidebar: docked ? (
      <>
        <div className={styles.documentLibrary} style={{ width: libraryWidth }}>
          {shelf}
        </div>
        <DocumentPanelDivider
          panel="left"
          width={libraryWidth}
          onResize={(documentLibraryWidth) => {
            ui.setState({ documentLibraryWidth });
          }}
        />
      </>
    ) : null,
    screen,
    entityLinks,
  };
}
