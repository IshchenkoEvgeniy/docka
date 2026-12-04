import { useEffect, useMemo, useState } from 'react';
import type * as Y from 'yjs';
import { documentLinks, resolveLink, type DocumentId, type LinkCandidate } from '../../../core';
import { t } from '../../../i18n';
import type { DocumentNavigation } from './useDocumentLinks';
import styles from './DocumentScreen.module.css';

interface OutgoingLinksProps {
  readonly text: Y.Text;
  readonly documentId: DocumentId;
  readonly candidates: readonly LinkCandidate[];
  readonly navigate: DocumentNavigation;
}

export function OutgoingLinks({ text, documentId, candidates, navigate }: OutgoingLinksProps) {
  const [source, setSource] = useState(() => text.toJSON());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setSource(text.toJSON());
      }, 180);
    };
    text.observe(update);
    return () => {
      clearTimeout(timer);
      text.unobserve(update);
    };
  }, [text]);
  const links = useMemo(() => documentLinks(source), [source]);
  return (
    <section aria-label={t('documents.inspector.outgoing')}>
      {links.length === 0 && (
        <p className={styles.outlineEmpty}>{t('documents.inspector.empty')}</p>
      )}
      <ul className={styles.outlineList}>
        {links.map((link) => {
          const target = link.target === '' ? null : resolveLink(link.target, candidates);
          const candidate = target?.status === 'missing' ? null : target?.candidate;
          return (
            <li key={link.from}>
              <button
                type="button"
                className={styles.outlineItem}
                disabled={candidate === null}
                onClick={() => {
                  if (candidate?.kind === 'board') navigate.openBoard(candidate.id);
                  else if (candidate?.kind === 'entity') navigate.openEntity(candidate.id);
                  else navigate.openDocument(candidate?.id ?? documentId, link.heading);
                }}
              >
                {link.label ?? [link.target, link.heading].filter(Boolean).join(' › ')}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
