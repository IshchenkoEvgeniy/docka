import { Icon } from '../../../ui';
import styles from './Library.module.css';

/** Значок записи библиотеки: свой (эмодзи, ADR 0016) или обычный — папка или документ. */
export function LibraryIcon({
  icon,
  fallback,
}: {
  icon: string | undefined;
  fallback: 'folder' | 'document';
}) {
  if (icon === undefined || icon === '') return <Icon name={fallback} size={18} />;
  return (
    <span className={styles.customIcon} aria-hidden="true">
      {icon}
    </span>
  );
}
