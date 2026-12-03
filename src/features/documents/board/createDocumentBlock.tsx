import type { Text } from '@codemirror/state';
import { useMemo, type ComponentType } from 'react';
import { DocumentIdSchema, findBlock } from '../../../core';
import type { DocumentBlockProps } from '../../../elements';
import { t } from '../../../i18n';
import { DocumentEditor } from '../editor/DocumentEditor';
import type { LinkSupport } from '../editor/linkSupport';
import { useLinkCandidates } from '../links/useLinkCandidates';
import type { DocumentNavigation } from '../screen/useDocumentLinks';
import { useDocumentText } from '../screen/useDocumentText';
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

/**
 * Редактор блока документа для карточки на доске (ADR 0014): привязан ко всему тексту,
 * но показывает и правит только блок с меткой `^id` (blockScope). Отдельная история отмены.
 */
export function createDocumentBlock(sources: BlockSources): ComponentType<DocumentBlockProps> {
  return function DocumentBlock({
    documentId,
    blockId,
    editing,
    onStopEditing,
  }: DocumentBlockProps) {
    const parsed = DocumentIdSchema.safeParse(documentId);
    const session = sources.session();
    const text = useDocumentText(session.project, parsed.success ? parsed.data : null);
    const scope = useMemo(() => (doc: Text) => findBlock(doc.toString(), blockId), [blockId]);
    const links = useBlockLinks(sources);
    if (text.status !== 'ready')
      return <p className={styles.muted}>{t('documents.screen.loading')}</p>;
    if (findBlock(text.text.toJSON(), blockId) === null)
      return <p className={styles.muted}>{t('elements.document.blockMissing')}</p>;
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
  };
}
