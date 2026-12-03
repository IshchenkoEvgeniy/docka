import { CONTROL_ATTRIBUTE } from '../../canvas';
import { t } from '../../i18n';
import { Icon, cardColor } from '../../ui';
import { useElementRuntime } from '../runtime';
import type { ElementViewProps } from '../types';
import type { DocumentElementData } from './schema';
import { BlockCard } from './BlockCard';
import { useDocumentEntry } from './useDocumentEntry';
import styles from './Document.module.css';

/** Карточка документа целиком: название и начало текста; «Открыть» — экран документа. */
export function DocumentCard({ element, data, editing }: ElementViewProps<DocumentElementData>) {
  const { blockId } = data;
  if (blockId !== null)
    return <BlockCard element={element} data={{ ...data, blockId }} editing={editing} />;
  return <WholeDocumentCard element={element} data={data} editing={editing} />;
}

function WholeDocumentCard({ element, data }: ElementViewProps<DocumentElementData>) {
  const entry = useDocumentEntry(data.documentId);
  const runtime = useElementRuntime();
  const gone = entry === null || entry.deleted;
  const title = gone
    ? t(entry === null ? 'elements.document.missing' : 'elements.document.deleted')
    : entry.title || t('documents.untitled');
  const excerpt = gone ? '' : (entry.excerpt ?? t('elements.document.loading'));
  return (
    <div className={styles.card} style={{ background: cardColor(element.color) }}>
      <div className={styles.header}>
        <Icon name="document" size={20} />
        <span className={gone ? styles.titleMuted : styles.title} title={title}>
          {title}
        </span>
        {runtime.openDocument !== undefined && (
          <button
            {...{ [CONTROL_ATTRIBUTE]: '' }}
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
      <p className={excerpt === '' ? styles.empty : styles.excerpt}>
        {excerpt === '' && !gone ? t('elements.document.empty') : excerpt}
      </p>
    </div>
  );
}
