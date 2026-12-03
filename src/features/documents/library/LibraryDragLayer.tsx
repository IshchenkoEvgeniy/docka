import { t } from '../../../i18n';
import { Icon } from '../../../ui';
import { DROP_ATTRIBUTE } from './libraryDrop';
import type { LibraryDragState } from './useLibraryDrag';
import styles from './Library.module.css';

/** Место «в корень» под деревом: видно только во время переноса. */
export function RootDropZone({ drag }: { drag: LibraryDragState | null }) {
  if (drag === null) return null;
  return (
    <div
      className={drag.target === null ? styles.rootZoneActive : styles.rootZone}
      {...{ [DROP_ATTRIBUTE]: '' }}
    >
      {t('documents.library.dropRoot')}
    </div>
  );
}

/** Подпись переносимой строки у указателя. */
export function DragGhost({ drag }: { drag: LibraryDragState | null }) {
  if (drag === null) return null;
  return (
    <div
      className={drag.target === undefined ? styles.ghostBlocked : styles.ghost}
      style={{ left: drag.x, top: drag.y }}
      aria-live="polite"
    >
      <Icon name={drag.icon} size={16} />
      <span>{t('documents.library.dragging', { name: drag.label })}</span>
    </div>
  );
}
