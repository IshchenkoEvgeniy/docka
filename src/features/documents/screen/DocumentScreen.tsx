import type { EditorView } from '@codemirror/view';
import { openSearchPanel } from '@codemirror/search';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  folderLookup,
  isDocumentInTrash,
  normalizeName,
  type Board,
  type DocumentId,
} from '../../../core';
import { t } from '../../../i18n';
import { Button, isModalOpen } from '../../../ui';
import { isMacPlatform, matchesCombo, parseCombo, PROJECT_SEARCH_COMBO } from '../../hotkeys';
import { DOCUMENT_FIND_COMBO } from '../editor/documentHotkeys';
import { IconDialog } from '../library/IconDialog';
import { documentLabel } from '../library/libraryMenus';
import type { AssetStore } from '../../../data';
import type { DocumentsSession } from '../useDocuments';
import { PlaceMenu } from './PlaceMenu';
import { BlockMenu } from './BlockMenu';
import { DocumentWorkspace, type DocumentMode, type DocumentPanel } from './DocumentWorkspace';
import type { DocumentPositions } from './documentPosition';
import { DocumentHeaderAction } from './DocumentHeaderAction';
import { DocumentPath } from './DocumentPath';
import { type DocumentNavigation } from './useDocumentLinks';
import { useDocumentText } from './useDocumentText';
import styles from './DocumentScreen.module.css';

const searchShortcut = parseCombo(PROJECT_SEARCH_COMBO);
const findShortcut = parseCombo(DOCUMENT_FIND_COMBO);

export interface DocumentScreenProps {
  readonly documentId: DocumentId;
  readonly session: DocumentsSession;
  /** Живые доски проекта — цели ссылок. */
  readonly boards: readonly Board[];
  readonly navigate: DocumentNavigation;
  /** Файлы проекта: картинки и вложения в тексте. */
  readonly assets: AssetStore | null;
  readonly openAsset: ((asset: string, mime: string) => Promise<void>) | null;
  readonly onBack: () => void;
  readonly onLibrary: () => void;
  readonly onSearch: () => void;
  readonly positions: DocumentPositions;
  readonly panel: DocumentPanel;
  readonly panelWidth: number;
  readonly onPanelResize: (width: number) => void;
  readonly setPanel: (panel: DocumentPanel) => void;
  /** «Блок на доску»: карточка блока под курсором — на доску; null — некуда. */
  readonly placeBlock: ((blockId: string) => void) | null;
  /** «Разложить на доску»: карточки разделов верхнего уровня сеткой; null — некуда. */
  readonly spread: ((blockIds: readonly string[]) => void) | null;
}

function Notice({ text, onBack }: { text: string; onBack: () => void }) {
  return (
    <div className={styles.notice}>
      <p>{text}</p>
      <Button onClick={onBack}>{t('documents.screen.back')}</Button>
    </div>
  );
}

/** Документ на весь экран: название, текст с живым просмотром, оглавление (ТЗ, раздел 6А). */
export function DocumentScreen(props: DocumentScreenProps) {
  const { documentId, session, onBack, onLibrary, onSearch } = props;
  const { library, actions } = session;
  const record = library.documents.find((document) => document.id === documentId);
  const lookup = useMemo(() => folderLookup(library.folders), [library.folders]);
  const missing = record === undefined || isDocumentInTrash(record, lookup);
  const text = useDocumentText(session.project, documentId);
  const { panel, setPanel } = props;
  const [view, setView] = useState<EditorView | null>(null);
  const [choosingIcon, setChoosingIcon] = useState(false);
  const [mode, setMode] = useState<DocumentMode>('live');
  const findHost = useRef<HTMLDivElement>(null);
  const reading = mode === 'reading';
  const ready = !missing && text.status === 'ready';
  const { placeBlock, spread } = props;
  const toggle = (next: Exclude<DocumentPanel, null>) => {
    setPanel(panel === next ? null : next);
  };
  const toggleMode = (next: DocumentMode): void => {
    if (text.status !== 'ready') return;
    text.undoManager.stopCapturing();
    setMode((current) => (current === next ? 'live' : next));
  };
  const find = () => {
    if (view !== null) openSearchPanel(view);
  };
  useEffect(() => {
    if (view === null) return undefined;
    const findInActiveDocument = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        isModalOpen() ||
        !matchesCombo(event, findShortcut, isMacPlatform())
      )
        return;
      event.preventDefault();
      openSearchPanel(view);
    };
    window.addEventListener('keydown', findInActiveDocument);
    return () => {
      window.removeEventListener('keydown', findInActiveDocument);
    };
  }, [view]);
  const rename = (title: string): string | null => {
    const previous = record?.title ?? '';
    const error = actions.run({ kind: 'updateDocument', documentId, changes: { title } });
    if (
      error === null &&
      previous.trim() !== '' &&
      normalizeName(previous) !== normalizeName(title)
    )
      session.offerRewrite(previous, title);
    return error;
  };
  return (
    <div
      className={styles.screen}
      onKeyDownCapture={(event) => {
        if (!matchesCombo(event, searchShortcut, isMacPlatform()) || isModalOpen()) return;
        event.preventDefault();
        event.stopPropagation();
        onSearch();
      }}
    >
      <header className={styles.header}>
        <DocumentHeaderAction
          label={t('documents.screen.back')}
          icon="arrowLeft"
          onClick={onBack}
        />
        {!missing && (
          <DocumentPath document={record} folders={library.folders} onLibrary={onLibrary} />
        )}
        <span className={styles.spacer} />
        <DocumentHeaderAction
          label={t('project.search')}
          icon="search"
          caption={null}
          onClick={onSearch}
        />
        <DocumentHeaderAction
          label={t('documents.find.title')}
          icon="findDocument"
          caption={null}
          disabled={view === null}
          onClick={find}
        />
        <DocumentHeaderAction
          label={t('documents.screen.reading')}
          icon="book"
          caption={null}
          pressed={reading}
          disabled={!ready}
          onClick={() => {
            toggleMode('reading');
          }}
        />
        <DocumentHeaderAction
          label={t('documents.screen.source')}
          caption={t('documents.screen.sourceLabel')}
          icon="code"
          pressed={mode === 'source'}
          disabled={!ready}
          onClick={() => {
            toggleMode('source');
          }}
        />
        <DocumentHeaderAction
          label={t('documents.outline.show')}
          icon="note"
          pressed={panel === 'outline'}
          onClick={() => {
            toggle('outline');
          }}
        />
        <DocumentHeaderAction
          label={t('documents.backlinks.show')}
          icon="link"
          pressed={panel === 'backlinks'}
          onClick={() => {
            toggle('backlinks');
          }}
        />
        {!reading && (
          <BlockMenu
            view={view}
            session={session}
            place={placeBlock}
            undoManager={text.status === 'ready' ? text.undoManager : null}
          />
        )}
        {!reading && placeBlock !== null && spread !== null && (
          <PlaceMenu view={view} session={session} placeBlock={placeBlock} spread={spread} />
        )}
        <DocumentHeaderAction
          label={t('project.documentsButton')}
          icon="document"
          onClick={onLibrary}
        />
      </header>
      <div className={styles.findHost} ref={findHost} />
      {missing ? (
        <Notice text={t('documents.screen.missing')} onBack={onBack} />
      ) : text.status === 'ready' ? (
        <DocumentWorkspace
          {...props}
          record={record}
          onRename={rename}
          onIcon={() => {
            setChoosingIcon(true);
          }}
          text={text}
          view={view}
          onView={setView}
          panel={panel}
          onPanel={setPanel}
          mode={mode}
          findHost={findHost}
          onClosePanel={() => {
            setPanel(null);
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
      {choosingIcon && !missing && (
        <IconDialog
          name={documentLabel(record)}
          current={record.icon}
          onSave={(icon) => actions.run({ kind: 'updateDocument', documentId, changes: { icon } })}
          onClose={() => {
            setChoosingIcon(false);
          }}
        />
      )}
    </div>
  );
}
