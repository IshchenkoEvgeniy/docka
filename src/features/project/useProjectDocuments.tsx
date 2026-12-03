import type { ReactNode } from 'react';
import { useStore } from 'zustand';
import type { DocumentId } from '../../core';
import type { OpenProject } from '../../data';
import { DocumentOverlays, DocumentScreen, type DocumentsSession } from '../documents';
import type { Workspace } from '../workspace';
import type { ProjectUi } from './projectUi';
import styles from './Project.module.css';

interface ProjectDocumentsInput {
  readonly project: OpenProject;
  readonly documents: DocumentsSession;
  readonly documentId: DocumentId | null;
  readonly ui: ProjectUi;
  readonly workspace: Workspace;
}

export interface ProjectDocuments {
  readonly openLibrary: () => void;
  /** Библиотека и сообщения поверх доски. */
  readonly overlays: ReactNode;
  /** Экран открытого документа; null — документ не открыт. */
  readonly screen: ReactNode;
}

/** Документы на экране проекта (ADR 0014): библиотека поверх доски и экран документа. */
export function useProjectDocuments(input: ProjectDocumentsInput): ProjectDocuments {
  const { project, documents, documentId, ui, workspace } = input;
  const libraryOpen = useStore(ui, (state) => state.documents);
  const openLibrary = (): void => {
    ui.setState({ documents: true });
  };
  const overlays = (
    <DocumentOverlays
      session={documents}
      libraryOpen={libraryOpen}
      onOpen={(id) => {
        ui.setState({ documents: false });
        workspace.openDocument(id);
      }}
      onCloseLibrary={() => {
        ui.setState({ documents: false });
      }}
    />
  );
  const screen =
    documentId === null ? null : (
      <div className={styles.body}>
        <div className={styles.board}>
          <DocumentScreen
            project={project}
            documentId={documentId}
            library={documents.library}
            actions={documents.actions}
            onBack={() => {
              workspace.openDocument(null);
            }}
            onLibrary={openLibrary}
          />
          {overlays}
        </div>
      </div>
    );
  return { openLibrary, overlays, screen };
}
