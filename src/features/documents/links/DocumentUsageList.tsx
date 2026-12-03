import type { DocumentId } from '../../../core';
import { t } from '../../../i18n';
import type { DocumentsSession } from '../useDocuments';
import { useDocumentUsage } from './useDocumentUsage';
import styles from './Backlinks.module.css';

interface DocumentUsageListProps {
  readonly documentId: DocumentId;
  readonly session: DocumentsSession;
  readonly onOpenBoard: (boardId: string) => void;
}

/** «Где используется»: доски, где лежат карточки документа (ТЗ, раздел 6А). */
export function DocumentUsageList({ documentId, session, onOpenBoard }: DocumentUsageListProps) {
  const usage = useDocumentUsage(session.project, documentId);
  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>{t('documents.usage.title')}</h3>
      {usage.status === 'ready' && usage.boards.length > 0 ? (
        <ul className={styles.list}>
          {usage.boards.map((board) => (
            <li key={board.boardId}>
              <button
                type="button"
                className={styles.item}
                onClick={() => {
                  onOpenBoard(board.boardId);
                }}
              >
                <span className={styles.title}>{board.title || t('project.gallery.untitled')}</span>
                <span className={styles.line}>
                  {t('documents.usage.cards', { count: board.count })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.muted}>
          {usage.status === 'loading'
            ? t('documents.usage.loading')
            : usage.status === 'error'
              ? t('documents.usage.failed')
              : t('documents.usage.none')}
        </p>
      )}
    </section>
  );
}
