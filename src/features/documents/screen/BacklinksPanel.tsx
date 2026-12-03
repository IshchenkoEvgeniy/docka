import type { Board, DocumentId } from '../../../core';
import { t } from '../../../i18n';
import { Button } from '../../../ui';
import { BacklinksList } from '../links/BacklinksList';
import { DocumentUsageList } from '../links/DocumentUsageList';
import type { DocumentsSession } from '../useDocuments';
import type { DocumentNavigation } from './useDocumentLinks';
import styles from './DocumentScreen.module.css';

interface BacklinksPanelProps {
  readonly documentId: DocumentId;
  readonly session: DocumentsSession;
  readonly boards: readonly Board[];
  readonly navigate: DocumentNavigation;
  readonly onClose: () => void;
}

/** Панель «Ссылаются сюда»: документы со ссылками на этот документ. */
export function BacklinksPanel({
  documentId,
  session,
  boards,
  navigate,
  onClose,
}: BacklinksPanelProps) {
  return (
    <aside className={styles.outline} aria-label={t('documents.backlinks.title')}>
      <header className={styles.outlineHeader}>
        <span className={styles.outlineTitle}>{t('documents.backlinks.title')}</span>
        <Button variant="ghost" onClick={onClose}>
          {t('common.close')}
        </Button>
      </header>
      <BacklinksList
        target={{ kind: 'document', id: documentId }}
        session={session}
        boards={boards}
        onOpen={(id) => {
          navigate.openDocument(id, null);
        }}
      />
      <DocumentUsageList
        documentId={documentId}
        session={session}
        onOpenBoard={navigate.openBoard}
      />
    </aside>
  );
}
