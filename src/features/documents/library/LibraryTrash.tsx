import { useState } from 'react';
import type { DocumentFolder, MarkdownDocument } from '../../../core';
import { t } from '../../../i18n';
import { Button, Icon } from '../../../ui';
import { documentLabel } from './libraryMenus';
import type { LibraryTrash as Trash } from './libraryModel';
import styles from './Library.module.css';

interface LibraryTrashProps {
  readonly trash: Trash;
  readonly onRestoreFolder: (folder: DocumentFolder) => void;
  readonly onRestoreDocument: (document: MarkdownDocument) => void;
}

function TrashRow({
  icon,
  label,
  onRestore,
}: {
  icon: 'folder' | 'document';
  label: string;
  onRestore: () => void;
}) {
  return (
    <li className={styles.trashRow}>
      <Icon name={icon} size={18} />
      <span className={styles.rowTitle}>{label}</span>
      <Button variant="ghost" onClick={onRestore}>
        {t('documents.library.restore')}
      </Button>
    </li>
  );
}

/** Удалённые папки и документы: хранятся 30 дней, их можно восстановить. */
export function LibraryTrash({ trash, onRestoreFolder, onRestoreDocument }: LibraryTrashProps) {
  const [open, setOpen] = useState(false);
  const count = trash.folders.length + trash.documents.length;
  if (count === 0) return null;
  return (
    <section className={styles.trash}>
      <button
        type="button"
        className={styles.trashToggle}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <span className={open ? styles.chevronOpen : styles.chevron}>
          <Icon name="chevronDown" size={16} />
        </span>
        <Icon name="trash" size={18} />
        {t('documents.library.trash', { count })}
      </button>
      {open && (
        <ul className={styles.rows}>
          {trash.folders.map((folder) => (
            <TrashRow
              key={folder.id}
              icon="folder"
              label={folder.name}
              onRestore={() => {
                onRestoreFolder(folder);
              }}
            />
          ))}
          {trash.documents.map((document) => (
            <TrashRow
              key={document.id}
              icon="document"
              label={documentLabel(document)}
              onRestore={() => {
                onRestoreDocument(document);
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
