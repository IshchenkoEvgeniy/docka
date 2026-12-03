import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useMemo, useState } from 'react';
import {
  documentOutline,
  folderLookup,
  isDocumentInTrash,
  normalizeName,
  type Board,
  type DocumentId,
  type MarkdownDocument,
} from '../../../core';
import { t } from '../../../i18n';
import { Button, Menu } from '../../../ui';
import { DocumentEditor } from '../editor/DocumentEditor';
import { IconDialog } from '../library/IconDialog';
import { documentLabel } from '../library/libraryMenus';
import { PropertiesPanel } from '../properties/PropertiesPanel';
import type { AssetStore } from '../../../data';
import type { DocumentsSession } from '../useDocuments';
import { useDocumentMedia } from './useDocumentMedia';
import { PlaceMenu } from './PlaceMenu';
import { BacklinksPanel } from './BacklinksPanel';
import { DocumentHeading } from './DocumentHeading';
import { DocumentOutline } from './DocumentOutline';
import { DocumentPath } from './DocumentPath';
import { DocumentToolbar } from './DocumentToolbar';
import { useDocumentLinks, type DocumentNavigation } from './useDocumentLinks';
import { useDocumentText, type DocumentTextState } from './useDocumentText';
import { useTextStats } from './useTextStats';
import styles from './DocumentScreen.module.css';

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

/** Переход к разделу после открытия по ссылке `[[Документ#Раздел]]`. */
function useAnchorJump(view: EditorView | null, session: DocumentsSession, documentId: DocumentId) {
  const { anchor, setAnchor } = session;
  useEffect(() => {
    if (view === null || anchor?.documentId !== documentId) return;
    const wanted = normalizeName(anchor.heading);
    const heading = documentOutline(view.state.doc.toString()).find(
      (item) => normalizeName(item.title) === wanted,
    );
    if (heading !== undefined)
      view.dispatch({
        selection: EditorSelection.cursor(heading.from),
        effects: EditorView.scrollIntoView(heading.from, { y: 'start', yMargin: 16 }),
      });
    setAnchor(null);
  }, [view, anchor, setAnchor, documentId]);
}

/** Боковая панель экрана документа. */
type SidePanel = 'outline' | 'backlinks' | null;

interface WorkspaceProps extends Omit<DocumentScreenProps, 'onBack' | 'onLibrary'> {
  readonly text: Extract<DocumentTextState, { status: 'ready' }>;
  readonly view: EditorView | null;
  readonly onView: (view: EditorView | null) => void;
  readonly panel: SidePanel;
  readonly onClosePanel: () => void;
  readonly record: MarkdownDocument;
  readonly onRename: (title: string) => string | null;
  readonly onIcon: () => void;
}

/** Текст, оглавление, кнопки разметки над клавиатурой и меню ссылок. */
function DocumentWorkspace(props: WorkspaceProps) {
  const { text, panel, onClosePanel, session, boards, navigate, documentId, view } = props;
  const { links, menu, closeMenu, followName } = useDocumentLinks({
    session,
    boards,
    navigate,
    documentId,
    view,
  });
  const media = useDocumentMedia({
    session,
    assets: props.assets,
    openAsset: props.openAsset,
    candidates: links.candidates,
    navigate,
  });
  useAnchorJump(view, session, documentId);
  const stats = useTextStats(text.text);
  return (
    <>
      <div className={styles.workspace}>
        <div className={styles.body}>
          <article className={styles.page}>
            <DocumentHeading
              document={props.record}
              stats={stats}
              onRename={props.onRename}
              onIcon={props.onIcon}
            />
            <PropertiesPanel text={text.text} view={view} onFollow={followName} />
            <hr className={styles.divider} />
            <DocumentEditor
              className={styles.editor}
              text={text.text}
              undoManager={text.undoManager}
              links={links}
              media={media}
              hint={t('documents.screen.hint')}
              label={t('documents.screen.editor')}
              onView={props.onView}
            />
          </article>
        </div>
        {panel === 'outline' && (
          <DocumentOutline text={text.text} view={view} onClose={onClosePanel} />
        )}
        {panel === 'backlinks' && (
          <BacklinksPanel
            documentId={documentId}
            session={session}
            boards={boards}
            navigate={navigate}
            onClose={onClosePanel}
          />
        )}
      </div>
      <DocumentToolbar view={view} undoManager={text.undoManager} />
      {menu !== null && (
        <Menu
          title={menu.title}
          closeLabel={t('common.close')}
          entries={menu.entries}
          position={menu.position}
          onClose={closeMenu}
        />
      )}
    </>
  );
}

/** Документ на весь экран: название, текст с живым просмотром, оглавление (ТЗ, раздел 6А). */
export function DocumentScreen(props: DocumentScreenProps) {
  const { documentId, session, onBack, onLibrary } = props;
  const { library, actions } = session;
  const record = library.documents.find((document) => document.id === documentId);
  const lookup = useMemo(() => folderLookup(library.folders), [library.folders]);
  const missing = record === undefined || isDocumentInTrash(record, lookup);
  const text = useDocumentText(session.project, documentId);
  const [panel, setPanel] = useState<SidePanel>(null);
  const [view, setView] = useState<EditorView | null>(null);
  const [choosingIcon, setChoosingIcon] = useState(false);
  const { placeBlock, spread } = props;
  const toggle = (next: Exclude<SidePanel, null>) => {
    setPanel(panel === next ? null : next);
  };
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
    <div className={styles.screen}>
      <header className={styles.header}>
        <Button variant="ghost" onClick={onBack}>
          {t('documents.screen.back')}
        </Button>
        {!missing && (
          <DocumentPath document={record} folders={library.folders} onLibrary={onLibrary} />
        )}
        <span className={styles.spacer} />
        <Button
          variant="ghost"
          pressed={panel === 'outline'}
          onClick={() => {
            toggle('outline');
          }}
        >
          {t('documents.outline.show')}
        </Button>
        <Button
          variant="ghost"
          pressed={panel === 'backlinks'}
          onClick={() => {
            toggle('backlinks');
          }}
        >
          {t('documents.backlinks.show')}
        </Button>
        {placeBlock !== null && spread !== null && (
          <PlaceMenu view={view} session={session} placeBlock={placeBlock} spread={spread} />
        )}
        <Button variant="ghost" onClick={onLibrary}>
          {t('project.documentsButton')}
        </Button>
      </header>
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
