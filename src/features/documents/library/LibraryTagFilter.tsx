import { useTags } from '../../../elements';
import { t } from '../../../i18n';
import styles from './Library.module.css';

interface LibraryTagFilterProps {
  readonly value: string | null;
  readonly onChange: (tagName: string | null) => void;
}

/** Фильтр библиотеки по тегу проекта: отмеченному у документа или написанному в тексте. */
export function LibraryTagFilter({ value, onChange }: LibraryTagFilterProps) {
  const tags = useTags();
  const names = [...tags.values()]
    .filter((tag) => (tag.mergedInto ?? null) === null)
    .map((tag) => tag.name)
    .sort((a, b) => a.localeCompare(b));
  if (names.length === 0) return null;
  return (
    <select
      className={styles.select}
      aria-label={t('documents.library.tagFilter')}
      value={value ?? ''}
      onChange={(event) => {
        onChange(event.target.value === '' ? null : event.target.value);
      }}
    >
      <option value="">{t('documents.library.anyTag')}</option>
      {names.map((name) => (
        <option key={name} value={name}>
          {`#${name}`}
        </option>
      ))}
    </select>
  );
}
