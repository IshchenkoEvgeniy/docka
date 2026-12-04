import type { DocumentId } from '../../core';
import { t } from '../../i18n';
import { DocumentLibrary } from './library/DocumentLibrary';
import { duplicateDocument } from './links/duplicateDocument';
import { findDocumentUsage } from './links/documentUsage';
import { exportDocument, pickImportSources, type DocumentIo } from './io/documentIo';
import { importDocuments } from './io/importDocuments';
import type { DocumentsSession } from './useDocuments';
import styles from './library/Library.module.css';

/** Импорт выбранных файлов и итог сообщением. */
function runImport(session: DocumentsSession, io: DocumentIo, folder: boolean): void {
  pickImportSources(folder)
    .then(async (sources) => {
      if (sources.length === 0) return;
      const report = await importDocuments(session, sources, io.storeFile);
      session.notify(t('documents.import.done', { ...report }));
    })
    .catch((error: unknown) => {
      console.error('Импорт документов не выполнен', error);
      session.notify(t('documents.library.failed', { error: String(error) }));
    });
}

interface DocumentOverlaysProps {
  readonly session: DocumentsSession;
  readonly libraryOpen: boolean;
  readonly onOpen: (documentId: DocumentId) => void;
  /** «На доску» — карточка документа на открытую доску; null — доска не открыта. */
  readonly onPlace: ((documentId: DocumentId) => void) | null;
  readonly onCloseLibrary: () => void;
  readonly docked: boolean;
  readonly active: DocumentId | null;
  readonly toggleDock: (() => void) | null;
  /** Платформа и файлы проекта для импорта и экспорта .md. */
  readonly io: DocumentIo;
}

/** Окна документов поверх доски или документа: библиотека и сообщение об ошибке. */
export function DocumentOverlays(props: DocumentOverlaysProps) {
  const { session, libraryOpen, onOpen, onPlace, onCloseLibrary } = props;
  return (
    <>
      {libraryOpen && (
        <DocumentLibrary
          data={session.library}
          actions={session.actions}
          index={session.index}
          onOpen={onOpen}
          onPlace={onPlace}
          countPlacements={async (documentId) =>
            (await findDocumentUsage(session.project, documentId)).length
          }
          onExport={(document) => {
            exportDocument(session, document, props.io).catch((error: unknown) => {
              console.error('Документ не экспортирован', error);
              session.notify(t('documents.library.failed', { error: String(error) }));
            });
          }}
          onImport={(folder) => {
            runImport(session, props.io, folder);
          }}
          onDuplicate={(document) => {
            duplicateDocument(session, document).then(
              (id) => {
                if (id !== null) onOpen(id);
              },
              (error: unknown) => {
                console.error('Документ не продублирован', error);
                session.notify(t('documents.library.failed', { error: String(error) }));
              },
            );
          }}
          onClose={onCloseLibrary}
          docked={props.docked}
          active={props.active}
          toggleDock={props.toggleDock}
        />
      )}
      {session.notice !== null && (
        <div className={styles.notice} role="status">
          <span>{session.notice.message}</span>
          {session.notice.action !== undefined && (
            <button
              type="button"
              className={styles.noticeAction}
              onClick={session.notice.action.run}
            >
              {session.notice.action.label}
            </button>
          )}
        </div>
      )}
    </>
  );
}
