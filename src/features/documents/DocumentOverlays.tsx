import type { DocumentId } from '../../core';
import { t } from '../../i18n';
import { DocumentLibrary } from './library/DocumentLibrary';
import { duplicateDocument } from './links/duplicateDocument';
import { findDocumentUsage } from './links/documentUsage';
import type { DocumentsSession } from './useDocuments';
import styles from './library/Library.module.css';

interface DocumentOverlaysProps {
  readonly session: DocumentsSession;
  readonly libraryOpen: boolean;
  readonly onOpen: (documentId: DocumentId) => void;
  /** «На доску» — карточка документа на открытую доску; null — доска не открыта. */
  readonly onPlace: ((documentId: DocumentId) => void) | null;
  readonly onCloseLibrary: () => void;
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
