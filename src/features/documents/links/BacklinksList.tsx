import type { Board, DocumentId } from '../../../core';
import { t } from '../../../i18n';
import { documentLabel } from '../library/libraryMenus';
import type { DocumentsSession } from '../useDocuments';
import { findBacklinks, type BacklinkTarget } from './backlinks';
import { useDocumentFacts } from './useDocumentFacts';
import { useLinkCandidates } from './useLinkCandidates';
import styles from './Backlinks.module.css';

interface BacklinksListProps {
  readonly target: BacklinkTarget;
  readonly session: DocumentsSession;
  readonly boards: readonly Board[];
  readonly onOpen: (documentId: DocumentId) => void;
}

/** Документы, которые ссылаются на цель, со строками ссылок (ТЗ, раздел 6А). */
export function BacklinksList({ target, session, boards, onOpen }: BacklinksListProps) {
  const candidates = useLinkCandidates(session.library, boards);
  const { ready, facts } = useDocumentFacts(session.index, session.library, true);
  if (!ready) return <p className={styles.muted}>{t('documents.backlinks.loading')}</p>;
  const found = findBacklinks(target, facts, session.library.documents, candidates);
  if (found.length === 0) return <p className={styles.muted}>{t('documents.backlinks.empty')}</p>;
  return (
    <ul className={styles.list}>
      {found.map(({ document, lines }) => (
        <li key={document.id}>
          <button
            type="button"
            className={styles.item}
            onClick={() => {
              onOpen(document.id);
            }}
          >
            <span className={styles.title}>{documentLabel(document)}</span>
            {lines.map((line) => (
              <span key={line} className={styles.line}>
                {line}
              </span>
            ))}
          </button>
        </li>
      ))}
    </ul>
  );
}
