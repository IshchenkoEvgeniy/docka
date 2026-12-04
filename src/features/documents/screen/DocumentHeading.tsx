import type { MarkdownDocument } from '../../../core';
import { formatDateTime, t } from '../../../i18n';
import { DocumentTitle } from './DocumentTitle';
import type { TextStats } from './useTextStats';
import styles from './DocumentScreen.module.css';

interface DocumentHeadingProps {
  readonly document: MarkdownDocument;
  readonly stats: TextStats;
  /** Возвращает текст ошибки или null. */
  readonly onRename: (title: string) => string | null;
  readonly onIcon: () => void;
  readonly reading?: boolean;
}

/**
 * Начало страницы, как в Notion и Craft: крупный значок, большое название и строка
 * «создан · слова · символы». Значок меняется нажатием.
 */
export function DocumentHeading({
  document,
  stats,
  onRename,
  onIcon,
  reading = false,
}: DocumentHeadingProps) {
  const icon = document.icon ?? '';
  return (
    <div className={styles.heading}>
      {reading ? (
        icon === '' ? null : (
          <span className={styles.pageIcon}>{icon}</span>
        )
      ) : icon === '' ? (
        <button type="button" className={styles.addIcon} onClick={onIcon}>
          {t('documents.screen.addIcon')}
        </button>
      ) : (
        <button
          type="button"
          className={styles.pageIcon}
          aria-label={t('documents.screen.changeIcon', { icon })}
          onClick={onIcon}
        >
          {icon}
        </button>
      )}
      {reading ? (
        <h1 className={styles.title}>{document.title || t('documents.untitled')}</h1>
      ) : (
        <DocumentTitle title={document.title} onRename={onRename} />
      )}
      <p className={styles.meta}>
        {[
          t('documents.screen.created', { date: formatDateTime(document.createdAt) }),
          t('documents.screen.words', { count: stats.words }),
          t('documents.screen.characters', { count: stats.characters }),
        ].join(' · ')}
      </p>
    </div>
  );
}
