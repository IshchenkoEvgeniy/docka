import { Fragment, useMemo } from 'react';
import { boardPath, folderLookup, type DocumentFolder, type MarkdownDocument } from '../../../core';
import { t } from '../../../i18n';
import { Icon } from '../../../ui';
import { LibraryIcon } from '../library/LibraryIcon';
import { documentLabel } from '../library/libraryMenus';
import styles from './DocumentScreen.module.css';

interface DocumentPathProps {
  readonly document: MarkdownDocument;
  readonly folders: readonly DocumentFolder[];
  /** Нажатие на путь открывает библиотеку — там видно всё дерево. */
  readonly onLibrary: () => void;
}

/** Где лежит документ: значок и папки от корня, как «📁 Мир › Города ›» перед названием. */
export function DocumentPath({ document, folders, onLibrary }: DocumentPathProps) {
  const path = useMemo(() => {
    if (document.folderId === null) return [];
    const byId = new Map(folders.map((folder) => [folder.id, folder]));
    return boardPath(document.folderId, folderLookup(folders).parentOf).flatMap((id) => {
      const folder = byId.get(id);
      return folder === undefined ? [] : [folder];
    });
  }, [document.folderId, folders]);
  return (
    <button
      type="button"
      className={styles.path}
      aria-label={t('documents.library.path', {
        path:
          path.length === 0
            ? t('documents.library.root')
            : path.map((folder) => folder.name).join(' / '),
      })}
      onClick={onLibrary}
    >
      {path.map((folder) => (
        <Fragment key={folder.id}>
          <LibraryIcon icon={folder.icon} fallback="folder" />
          <span className={styles.pathName}>{folder.name}</span>
          <span className={styles.pathSeparator} aria-hidden="true">
            <Icon name="chevronDown" size={14} />
          </span>
        </Fragment>
      ))}
      <LibraryIcon icon={document.icon} fallback="document" />
      <span className={styles.pathName}>{documentLabel(document)}</span>
    </button>
  );
}
