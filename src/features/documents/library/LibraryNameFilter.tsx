import { t } from '../../../i18n';
import styles from './Library.module.css';

export function LibraryNameFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const label = t('documents.library.filter');
  return (
    <input
      type="search"
      className={styles.filter}
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  );
}
