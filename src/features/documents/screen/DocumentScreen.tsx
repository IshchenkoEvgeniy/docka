import { useMemo } from 'react';
import { folderLookup, isDocumentInTrash, type DocumentId } from '../../../core';
import type { OpenProject } from '../../../data';
import { t } from '../../../i18n';
import { Button } from '../../../ui';
import { DocumentEditor } from '../editor/DocumentEditor';
import type { LibraryActions } from '../library/libraryActions';
import type { DocumentLibraryData } from '../library/useDocumentLibrary';
import { DocumentTitle } from './DocumentTitle';
import { useDocumentText } from './useDocumentText';
import styles from './DocumentScreen.module.css';

export interface DocumentScreenProps {
  readonly project: OpenProject;
  readonly documentId: DocumentId;
  readonly library: DocumentLibraryData;
  readonly actions: LibraryActions;
  readonly onBack: () => void;
  readonly onLibrary: () => void;
}

function Notice({ text, onBack }: { text: string; onBack: () => void }) {
  return (
    <div className={styles.notice}>
      <p>{text}</p>
      <Button onClick={onBack}>{t('documents.screen.back')}</Button>
    </div>
  );
}

/** Документ на весь экран: название и текст с живым просмотром (ТЗ, раздел 6А). */
export function DocumentScreen(props: DocumentScreenProps) {
  const { project, documentId, library, actions, onBack, onLibrary } = props;
  const record = library.documents.find((document) => document.id === documentId);
  const lookup = useMemo(() => folderLookup(library.folders), [library.folders]);
  const missing = record === undefined || isDocumentInTrash(record, lookup);
  const text = useDocumentText(project, documentId);
  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <Button variant="ghost" onClick={onBack}>
          {t('documents.screen.back')}
        </Button>
        {!missing && (
          <DocumentTitle
            title={record.title}
            onRename={(title) =>
              actions.run({ kind: 'updateDocument', documentId, changes: { title } })
            }
          />
        )}
        <Button variant="ghost" onClick={onLibrary}>
          {t('project.documentsButton')}
        </Button>
      </header>
      {missing ? (
        <Notice text={t('documents.screen.missing')} onBack={onBack} />
      ) : text.status === 'ready' ? (
        <div className={styles.body}>
          <DocumentEditor
            className={styles.editor}
            text={text.text}
            undoManager={text.undoManager}
            label={t('documents.screen.editor')}
          />
        </div>
      ) : (
        <Notice
          text={
            text.status === 'error'
              ? t('documents.screen.failed', { error: text.error })
              : t('documents.screen.loading')
          }
          onBack={onBack}
        />
      )}
    </div>
  );
}
