import type { Text } from '@codemirror/state';
import { useMemo, type ComponentType, type KeyboardEvent } from 'react';
import type { Text as YText, UndoManager } from 'yjs';
import {
  DocumentIdSchema,
  blockColumns,
  findBlock,
  outlineTree,
  type BlockRange,
} from '../../../core';
import type { DocumentBlockProps } from '../../../elements';
import { t } from '../../../i18n';
import { DocumentEditor } from '../editor/DocumentEditor';
import type { LinkSupport } from '../editor/linkSupport';
import { useLinkCandidates } from '../links/useLinkCandidates';
import type { DocumentNavigation } from '../screen/useDocumentLinks';
import { useDocumentText, type DocumentTextState } from '../screen/useDocumentText';
import { ChecklistView, TableView, useTextValue, viewFits } from './BlockViews';
import { ColumnsView } from './ColumnsView';
import { MindMapView } from './MindMapView';
import type { DocumentsSession } from '../useDocuments';
import styles from './Block.module.css';

export interface BlockSources {
  /** Свежие данные проекта: компонент создаётся один раз, а сессия меняется. */
  readonly session: () => DocumentsSession;
  readonly navigate: () => DocumentNavigation;
}

function useBlockLinks(sources: BlockSources): LinkSupport {
  const session = sources.session();
  const candidates = useLinkCandidates(session.library, []);
  return useMemo(
    () => ({
      candidates,
      tags: [],
      follow: (request) => {
        if (request.resolution.status === 'missing') return;
        const { candidate } = request.resolution;
        const navigate = sources.navigate();
        if (candidate.kind === 'document') navigate.openDocument(candidate.id, request.heading);
        else if (candidate.kind === 'board') navigate.openBoard(candidate.id);
        else navigate.openEntity(candidate.id);
      },
    }),
    [candidates, sources],
  );
}

interface ReadyProps extends Omit<DocumentBlockProps, 'documentId'> {
  readonly text: Extract<DocumentTextState, { status: 'ready' }>;
  readonly links: LinkSupport;
  /** Название документа — корень карты, если у списка нет общего пункта. */
  readonly title: string;
}

/** Ctrl+Z в виде отменяет правку документа, а не прошлое действие на доске. */
function undoInView(event: KeyboardEvent, history: UndoManager): void {
  if (!event.ctrlKey && !event.metaKey) return;
  // Набранное, но не записанное в ячейку отменяет само поле.
  if (event.target instanceof Element && event.target.closest('[data-draft]') !== null) return;
  const redo = event.code === 'KeyY' || (event.code === 'KeyZ' && event.shiftKey);
  if (!redo && event.code !== 'KeyZ') return;
  if (!(redo ? history.canRedo() : history.canUndo())) return;
  event.preventDefault();
  event.stopPropagation();
  if (redo) history.redo();
  else history.undo();
}

function BlockView(props: {
  readonly text: YText;
  readonly source: string;
  readonly block: BlockRange;
  readonly view: string;
  readonly title: string;
}) {
  const { text, source, block, view, title } = props;
  const tree = view === 'mindmap' ? outlineTree(source, block, title) : null;
  if (tree !== null) return <MindMapView tree={tree} text={text} />;
  const columns = view === 'columns' ? blockColumns(source, block) : null;
  if (columns !== null) return <ColumnsView columns={columns} text={text} />;
  const View = view === 'table' ? TableView : ChecklistView;
  return <View text={text} source={source} block={block} />;
}

/** Блок с загруженным текстом: вид (чек-лист, таблица) или текст с правкой. */
function ReadyBlock({ text, links, title, blockId, view, editing, onStopEditing }: ReadyProps) {
  const source = useTextValue(text.text);
  const scope = useMemo(() => (doc: Text) => findBlock(doc.toString(), blockId), [blockId]);
  const block = findBlock(source, blockId);
  if (block === null) return <p className={styles.muted}>{t('elements.document.blockMissing')}</p>;
  if (!editing && viewFits(view, source, block))
    return (
      <div
        onKeyDown={(event) => {
          undoInView(event, text.undoManager);
        }}
      >
        <BlockView text={text.text} source={source} block={block} view={view} title={title} />
      </div>
    );
  return (
    <div
      className={styles.block}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onStopEditing();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onStopEditing();
      }}
    >
      <DocumentEditor
        text={text.text}
        undoManager={text.undoManager}
        scope={scope}
        links={links}
        editable={editing}
        label={t('documents.screen.editor')}
      />
    </div>
  );
}

/**
 * Блок документа для карточки на доске (ADR 0014): привязан ко всему тексту, но показывает
 * и правит только блок с меткой `^id` (blockScope); вид «чек-лист» и «таблица» правят
 * текст точечно. Отдельная история отмены.
 */
export function createDocumentBlock(sources: BlockSources): ComponentType<DocumentBlockProps> {
  return function DocumentBlock({ documentId, ...rest }: DocumentBlockProps) {
    const parsed = DocumentIdSchema.safeParse(documentId);
    const session = sources.session();
    const text = useDocumentText(session.project, parsed.success ? parsed.data : null);
    const links = useBlockLinks(sources);
    if (text.status !== 'ready')
      return <p className={styles.muted}>{t('documents.screen.loading')}</p>;
    const record = session.library.documents.find((document) => document.id === documentId);
    const named = record === undefined || record.title.trim() === '' ? null : record.title;
    const title = named ?? t('documents.untitled');
    return <ReadyBlock {...rest} text={text} links={links} title={title} />;
  };
}
