import { useState } from 'react';
import { t } from '../../../i18n';
import styles from './DocumentScreen.module.css';

interface DocumentTitleProps {
  readonly title: string;
  /** Возвращает текст ошибки или null. */
  readonly onRename: (title: string) => string | null;
}

/** Название документа в шапке: правится на месте, сохраняется по Enter и при уходе из поля. */
export function DocumentTitle({ title, onRename }: DocumentTitleProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft.trim() !== title) onRename(draft.trim());
    setDraft(null);
  };
  return (
    <input
      className={styles.title}
      aria-label={t('documents.screen.title')}
      placeholder={t('documents.untitled')}
      maxLength={200}
      value={draft ?? title}
      onChange={(event) => {
        setDraft(event.target.value);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          setDraft(null);
          event.currentTarget.blur();
        }
      }}
    />
  );
}
