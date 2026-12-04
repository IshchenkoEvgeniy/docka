import { t } from '../../../i18n';
import { Button, Icon, Segmented } from '../../../ui';
import styles from './Library.module.css';
import type { LibrarySort } from './libraryModel';
import { LibraryTagFilter } from './LibraryTagFilter';

interface LibraryToolbarProps {
  readonly docked: boolean;
  readonly sort: LibrarySort;
  readonly onSort: (sort: LibrarySort) => void;
  readonly tag: string | null;
  readonly onTag: (tag: string | null) => void;
  readonly onCreate: () => void;
  readonly onNewFolder: () => void;
}

export function LibraryToolbar(props: LibraryToolbarProps) {
  const newDocument = t('documents.library.newDocument');
  const newFolder = t('documents.library.newFolder');
  return (
    <div className={styles.bar}>
      <Button
        className={styles.createAction}
        variant={props.docked ? 'ghost' : 'primary'}
        aria-label={newDocument}
        title={newDocument}
        onClick={props.onCreate}
      >
        {props.docked && <Icon name="plus" size={18} />}
        <span>{newDocument}</span>
      </Button>
      <Button
        className={styles.createAction}
        variant={props.docked ? 'ghost' : 'default'}
        aria-label={newFolder}
        title={newFolder}
        onClick={props.onNewFolder}
      >
        {props.docked && <Icon name="folderPlus" size={18} />}
        <span>{newFolder}</span>
      </Button>
      <Segmented
        label={t('documents.library.sortLabel')}
        value={props.sort}
        options={[
          { value: 'title', label: t('documents.library.sortTitle') },
          { value: 'updated', label: t('documents.library.sortUpdated') },
        ]}
        onChange={props.onSort}
      />
      <LibraryTagFilter value={props.tag} onChange={props.onTag} />
    </div>
  );
}
