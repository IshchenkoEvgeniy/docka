import { useState } from 'react';
import { CONTROL_ATTRIBUTE } from '../../canvas';
import { t } from '../../i18n';
import { Icon, cardColor } from '../../ui';
import { useElementRuntime } from '../runtime';
import type { ElementViewProps } from '../types';
import type { DocumentElementData } from './schema';
import { useDocumentEntry } from './useDocumentEntry';
import styles from './Document.module.css';

/**
 * Карточка блока документа (раздел, список, таблица): живой просмотр блока, «Править» —
 * правка прямо в карточке, текст общий с документом (ADR 0014).
 */
export function BlockCard({
  element,
  data,
}: ElementViewProps<DocumentElementData & { blockId: string }>) {
  const entry = useDocumentEntry(data.documentId);
  const runtime = useElementRuntime();
  const [editing, setEditing] = useState(false);
  const gone = entry === null || entry.deleted;
  const title = gone
    ? t(entry === null ? 'elements.document.missing' : 'elements.document.deleted')
    : entry.title || t('documents.untitled');
  const Block = runtime.DocumentBlock;
  const control = { [CONTROL_ATTRIBUTE]: '' };
  // Текст без правки не ловит указатель; виды с флажками и ячейками — ловят.
  const interactive = editing || data.view !== 'text';
  return (
    <div className={styles.card} style={{ background: cardColor(element.color) }}>
      <div className={styles.header}>
        <Icon name="document" size={20} />
        <span className={gone ? styles.titleMuted : styles.title} title={title}>
          {title}
        </span>
        {Block !== undefined && (
          <button
            {...control}
            type="button"
            className={styles.open}
            disabled={gone}
            aria-pressed={editing}
            aria-label={t('elements.document.edit', { title })}
            title={t('elements.document.edit', { title })}
            onClick={(event) => {
              event.stopPropagation();
              setEditing(!editing);
            }}
          >
            <Icon name="edit" size={18} />
          </button>
        )}
        {runtime.openDocument !== undefined && (
          <button
            {...control}
            type="button"
            className={styles.open}
            disabled={gone}
            aria-label={t('elements.document.open', { title })}
            title={t('elements.document.open', { title })}
            onClick={(event) => {
              event.stopPropagation();
              runtime.openDocument?.(data.documentId);
            }}
          >
            <Icon name="line" size={18} />
          </button>
        )}
      </div>
      {gone || Block === undefined ? (
        <p className={styles.empty}>{gone ? '' : (entry.excerpt ?? '')}</p>
      ) : (
        <div
          {...(interactive ? control : {})}
          className={interactive ? styles.blockEditing : styles.block}
        >
          <Block
            documentId={data.documentId}
            blockId={data.blockId}
            view={data.view}
            editing={editing}
            onStopEditing={() => {
              setEditing(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
