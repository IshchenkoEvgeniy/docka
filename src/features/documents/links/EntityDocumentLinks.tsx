import type { Board, DocumentId } from '../../../core';
import { t } from '../../../i18n';
import type { DocumentsSession } from '../useDocuments';
import { BacklinksList } from './BacklinksList';
import styles from './Backlinks.module.css';

/** Раздел окна сущности: документы, где на неё стоит `[[ссылка]]`. */
export function EntityDocumentLinks(props: {
  readonly entityId: string;
  readonly session: DocumentsSession;
  readonly boards: readonly Board[];
  readonly onOpen: (documentId: DocumentId) => void;
}) {
  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>{t('documents.backlinks.inDocuments')}</h3>
      <BacklinksList
        target={{ kind: 'entity', id: props.entityId }}
        session={props.session}
        boards={props.boards}
        onOpen={props.onOpen}
      />
    </section>
  );
}
