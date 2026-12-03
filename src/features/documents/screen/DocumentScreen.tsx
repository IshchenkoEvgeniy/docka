import type { EditorView } from '@codemirror/view';
import { useMemo, useState } from 'react';
import { folderLookup, isDocumentInTrash, type DocumentId } from '../../../core';
import type { OpenProject } from '../../../data';
import { t } from '../../../i18n';
import { Button } from '../../../ui';
import { DocumentEditor } from '../editor/DocumentEditor';
import type { LibraryActions } from '../library/libraryActions';
import type { DocumentLibraryData } from '../library/useDocumentLibrary';
import { DocumentOutline } from './DocumentOutline';
import { DocumentTitle } from './DocumentTitle';
import { DocumentToolbar } from './DocumentToolbar';
import { useDocumentText, type DocumentTextState } from './useDocumentText';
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

interface WorkspaceProps {
  readonly text: Extract<DocumentTextState, { status: 'ready' }>;
  readonly outlineOpen: boolean;
  readonly onCloseOutline: () => void;
}

/** Текст, оглавление и кнопки разметки над клавиатурой. */
function DocumentWorkspace({ text, outlineOpen, onCloseOutline }: WorkspaceProps) {
  const [view, setView] = useState<EditorView | null>(null);
  return (
    <>
      <div className={styles.workspace}>
        <div className={styles.body}>
          <DocumentEditor
            className={styles.editor}
            text={text.text}
            undoManager={text.undoManager}
            label={t('documents.screen.editor')}
            onView={setView}
          />
        </div>
        {outlineOpen && <DocumentOutline text={text.text} view={view} onClose={onCloseOutline} />}
      </div>
      <DocumentToolbar view={view} undoManager={text.undoManager} />
    </>
  );
}

/** Документ на весь экран: название, текст с живым просмотром, оглавление (ТЗ, раздел 6А). */
export function DocumentScreen(props: DocumentScreenProps) {
  const { project, documentId, library, actions, onBack, onLibrary } = props;
  const record = library.documents.find((document) => document.id === documentId);
  const lookup = useMemo(() => folderLookup(library.folders), [library.folders]);
  const missing = record === undefined || isDocumentInTrash(record, lookup);
  const text = useDocumentText(project, documentId);
  const [outlineOpen, setOutlineOpen] = useState(false);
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
        <Button
          variant="ghost"
          pressed={outlineOpen}
          onClick={() => {
            setOutlineOpen(!outlineOpen);
          }}
        >
          {t('documents.outline.show')}
        </Button>
        <Button variant="ghost" onClick={onLibrary}>
          {t('project.documentsButton')}
        </Button>
      </header>
      {missing ? (
        <Notice text={t('documents.screen.missing')} onBack={onBack} />
      ) : text.status === 'ready' ? (
        <DocumentWorkspace
          text={text}
          outlineOpen={outlineOpen}
          onCloseOutline={() => {
            setOutlineOpen(false);
          }}
        />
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
