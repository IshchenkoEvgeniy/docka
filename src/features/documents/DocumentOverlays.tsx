import type { DocumentId } from '../../core';
import { DocumentLibrary } from './library/DocumentLibrary';
import type { DocumentsSession } from './useDocuments';
import styles from './library/Library.module.css';

interface DocumentOverlaysProps {
  readonly session: DocumentsSession;
  readonly libraryOpen: boolean;
  readonly onOpen: (documentId: DocumentId) => void;
  readonly onCloseLibrary: () => void;
}

/** Окна документов поверх доски или документа: библиотека и сообщение об ошибке. */
export function DocumentOverlays({
  session,
  libraryOpen,
  onOpen,
  onCloseLibrary,
}: DocumentOverlaysProps) {
  return (
    <>
      {libraryOpen && (
        <DocumentLibrary
          data={session.library}
          actions={session.actions}
          index={session.index}
          onOpen={onOpen}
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
