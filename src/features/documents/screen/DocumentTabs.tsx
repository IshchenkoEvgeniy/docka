import { useEffect, useRef } from 'react';
import type { DocumentId, MarkdownDocument } from '../../../core';
import { t } from '../../../i18n';
import { Icon } from '../../../ui';
import styles from './DocumentTabs.module.css';

interface DocumentTabsProps {
  readonly documents: readonly MarkdownDocument[];
  readonly active: DocumentId;
  readonly onOpen: (id: DocumentId) => void;
  readonly onClose: (id: DocumentId) => void;
}

export function DocumentTabs({ documents, active, onOpen, onClose }: DocumentTabsProps) {
  const tabs = useRef(new Map<DocumentId, HTMLButtonElement>());
  useEffect(() => {
    tabs.current
      .get(active)
      ?.parentElement?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);
  return (
    <div className={styles.tabs} role="tablist" aria-label={t('documents.tabs.title')}>
      {documents.map((document, index) => {
        const name = document.title || t('documents.untitled');
        const selected = document.id === active;
        return (
          <div className={styles.item} key={document.id} data-selected={selected}>
            <button
              type="button"
              className={styles.tab}
              title={name}
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              ref={(button) => {
                if (button === null) tabs.current.delete(document.id);
                else tabs.current.set(document.id, button);
              }}
              onClick={() => {
                onOpen(document.id);
              }}
              onKeyDown={(event) => {
                const length = documents.length;
                const targets: Readonly<Record<string, number>> = {
                  ArrowLeft: (index + length - 1) % length,
                  ArrowRight: (index + 1) % length,
                  Home: 0,
                  End: length - 1,
                };
                const target = documents[targets[event.key] ?? -1];
                if (target === undefined) return;
                event.preventDefault();
                onOpen(target.id);
                tabs.current.get(target.id)?.focus();
              }}
            >
              {document.icon ?? <Icon name="document" size={16} />}
              <span>{name}</span>
            </button>
            <button
              type="button"
              className={styles.close}
              aria-label={t('documents.tabs.close', { name })}
              onClick={() => {
                onClose(document.id);
              }}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
