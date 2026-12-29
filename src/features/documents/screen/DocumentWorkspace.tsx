import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, type CSSProperties, type RefObject } from 'react';
import {
  documentOutline,
  normalizeName,
  type Board,
  type DocumentId,
  type MarkdownDocument,
} from '../../../core';
import type { AssetStore } from '../../../data';
import { t } from '../../../i18n';
import { Button, Icon, Menu } from '../../../ui';
import { DocumentEditor } from '../editor/DocumentEditor';
import { PropertiesPanel } from '../properties/PropertiesPanel';
import type { DocumentsSession } from '../useDocuments';
import { BacklinksPanel } from './BacklinksPanel';
import { DocumentHeading } from './DocumentHeading';
import { DocumentOutline } from './DocumentOutline';
import { DocumentPanelDivider } from './DocumentPanelDivider';
import { OutgoingLinks } from './OutgoingLinks';
import { useDocumentPosition, type DocumentPositions } from './documentPosition';
import { DocumentToolbar } from './DocumentToolbar';
import { useDocumentLinks, type DocumentNavigation } from './useDocumentLinks';
import { useDocumentMedia } from './useDocumentMedia';
import type { DocumentTextState } from './useDocumentText';
import { useTextStats } from './useTextStats';
import styles from './DocumentScreen.module.css';

export type DocumentPanel = 'outline' | 'backlinks' | 'outgoing' | null;
export type DocumentMode = 'live' | 'source' | 'reading';

const panelIcons = {
  outline: 'note',
  backlinks: 'link',
  outgoing: 'line',
} as const;

interface WorkspaceProps {
  readonly documentId: DocumentId;
  readonly session: DocumentsSession;
  readonly boards: readonly Board[];
  readonly navigate: DocumentNavigation;
  readonly assets: AssetStore | null;
  readonly openAsset: ((asset: string, mime: string) => Promise<void>) | null;
  readonly text: Extract<DocumentTextState, { status: 'ready' }>;
  readonly view: EditorView | null;
  readonly onView: (view: EditorView | null) => void;
  readonly panel: DocumentPanel;
  readonly panelWidth: number;
  readonly onPanelResize: (width: number) => void;
  readonly onClosePanel: () => void;
  readonly onPanel: (panel: DocumentPanel) => void;
  readonly record: MarkdownDocument;
  readonly onRename: (title: string) => string | null;
  readonly onIcon: () => void;
  readonly mode: DocumentMode;
  readonly findHost: RefObject<HTMLDivElement | null>;
  readonly positions: DocumentPositions;
}

function useAnchorJump(view: EditorView | null, session: DocumentsSession, documentId: DocumentId) {
  const { anchor, setAnchor } = session;
  useEffect(() => {
    if (view === null || anchor?.documentId !== documentId) return;
    const wanted = normalizeName(anchor.heading);
    const same = documentOutline(view.state.doc.toString()).filter(
      (item) => normalizeName(item.title) === wanted,
    );
    const heading = same[anchor.index] ?? same[0];
    if (heading !== undefined)
      view.dispatch({
        selection: EditorSelection.cursor(heading.from),
        effects: EditorView.scrollIntoView(heading.from, { y: 'start', yMargin: 16 }),
      });
    setAnchor(null);
  }, [view, anchor, setAnchor, documentId]);
}

export function DocumentWorkspace(props: WorkspaceProps) {
  const { text, panel, onClosePanel, session, boards, navigate, documentId, view, mode } = props;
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
  const scroller = useDocumentPosition(
    props.positions,
    documentId,
    view,
    text.text,
    session.anchor?.documentId === documentId,
  );
  useAnchorJump(view, session, documentId);
  const stats = useTextStats(text.text);
  const reading = mode === 'reading';
  return (
    <>
      <div className={styles.workspace}>
        <div className={styles.body} ref={scroller}>
          <article className={styles.page}>
            <DocumentHeading
              document={props.record}
              stats={stats}
              reading={reading}
              onRename={props.onRename}
              onIcon={props.onIcon}
            />
            {mode !== 'source' && (
              <PropertiesPanel
                text={text.text}
                view={view}
                onFollow={followName}
                reading={reading}
              />
            )}
            <hr className={styles.divider} />
            <DocumentEditor
              className={styles.editor}
              text={text.text}
              undoManager={text.undoManager}
              links={links}
              media={media}
              hint={t('documents.screen.hint')}
              label={t('documents.screen.editor')}
              source={mode === 'source'}
              editable={!reading}
              findHost={props.findHost}
              onView={props.onView}
            />
          </article>
        </div>
        {panel !== null && (
          <>
            <DocumentPanelDivider
              panel="right"
              width={props.panelWidth}
              onResize={props.onPanelResize}
            />
            <div
              className={styles.inspector}
              style={{ '--document-panel-width': `${String(props.panelWidth)}px` } as CSSProperties}
            >
              <div
                className={styles.inspectorTabs}
                role="group"
                aria-label={t('documents.inspector.title')}
              >
                {(['outline', 'backlinks', 'outgoing'] as const).map((tab) => (
                  <Button
                    key={tab}
                    variant="ghost"
                    pressed={panel === tab}
                    aria-label={t(`documents.inspector.${tab}`)}
                    title={t(`documents.inspector.${tab}`)}
                    onClick={() => {
                      props.onPanel(tab);
                    }}
                  >
                    <Icon name={panelIcons[tab]} size={16} />
                  </Button>
                ))}
                <Button variant="ghost" aria-label={t('common.close')} onClick={onClosePanel}>
                  <Icon name="close" size={16} />
                </Button>
              </div>
              {panel === 'outline' && (
                <DocumentOutline text={text.text} view={view} onClose={onClosePanel} />
              )}
              {panel === 'outgoing' && (
                <OutgoingLinks
                  text={text.text}
                  documentId={documentId}
                  candidates={links.candidates}
                  navigate={navigate}
                />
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
          </>
        )}
      </div>
      {!reading && <DocumentToolbar view={view} undoManager={text.undoManager} />}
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
