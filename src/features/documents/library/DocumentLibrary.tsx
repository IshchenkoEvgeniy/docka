import { useMemo, useState } from 'react';
import {
  normalizeName,
  type DocumentFolderId,
  type DocumentId,
  type MarkdownDocument,
} from '../../../core';
import { t } from '../../../i18n';
import { Button, Icon, Menu, OWN_KEYS, cx } from '../../../ui';
import { useTags } from '../../../elements';
import type { DocumentIndex } from '../links/documentIndex';
import { documentHasTag } from '../links/tagFilter';
import { useDocumentFacts } from '../links/useDocumentFacts';
import type { LibraryActions } from './libraryActions';
import { documentLabel } from './libraryMenus';
import { buildLibrary, libraryTrash, type LibrarySort } from './libraryModel';
import { DragGhost, RootDropZone } from './LibraryDragLayer';
import { DROP_ATTRIBUTE } from './libraryDrop';
import { LibraryRows, type RowHandlers } from './LibraryRows';
import { LibraryToolbar } from './LibraryToolbar';
import { LibraryNameFilter } from './LibraryNameFilter';
import { DeleteDocumentDialog } from './DeleteDocumentDialog';
import { IconDialog } from './IconDialog';
import { ImportButton } from './ImportButton';
import { LibraryTrash } from './LibraryTrash';
import { NameDialog } from './NameDialog';
import type { DocumentLibraryData } from './useDocumentLibrary';
import { useLibraryDrag } from './useLibraryDrag';
import { useLibraryPopups, type LibraryDialog } from './useLibraryPopups';
import styles from './Library.module.css';

interface DocumentLibraryProps {
  readonly data: DocumentLibraryData;
  readonly actions: LibraryActions;
  /** Теги из текстов документов — для фильтра по тегу. */
  readonly index: DocumentIndex;
  readonly onOpen: (documentId: DocumentId) => void;
  readonly onPlace: ((documentId: DocumentId) => void) | null;
  /** На скольких досках лежит документ — чтобы спросить перед удалением. */
  readonly countPlacements: (documentId: DocumentId) => Promise<number>;
  readonly onDuplicate: (document: MarkdownDocument) => void;
  readonly onExport: (document: MarkdownDocument) => void;
  /** Импорт файлов .md (folder = false) или папки Obsidian. */
  readonly onImport: (folder: boolean) => void;
  readonly onClose: () => void;
  readonly docked: boolean;
  readonly active: DocumentId | null;
  readonly toggleDock: (() => void) | null;
}

function LibraryDialogView({
  dialog,
  actions,
  onClose,
}: {
  dialog: LibraryDialog;
  actions: LibraryActions;
  onClose: () => void;
}) {
  if (dialog.kind === 'newFolder')
    return (
      <NameDialog
        title={t('documents.dialog.newFolder')}
        label={t('documents.dialog.name')}
        initial={t('documents.dialog.newFolderName')}
        onSave={(name) => actions.createFolder(dialog.parentId, name)}
        onClose={onClose}
      />
    );
  if (dialog.kind === 'icon') {
    const { target } = dialog;
    return target.kind === 'folder' ? (
      <IconDialog
        name={target.folder.name}
        current={target.folder.icon}
        onSave={(icon) =>
          actions.run({ kind: 'setDocumentFolderIcon', folderId: target.folder.id, icon })
        }
        onClose={onClose}
      />
    ) : (
      <IconDialog
        name={documentLabel(target.document)}
        current={target.document.icon}
        onSave={(icon) =>
          actions.run({
            kind: 'updateDocument',
            documentId: target.document.id,
            changes: { icon },
          })
        }
        onClose={onClose}
      />
    );
  }
  if (dialog.kind === 'renameFolder')
    return (
      <NameDialog
        title={t('documents.dialog.renameFolder')}
        label={t('documents.dialog.name')}
        initial={dialog.folder.name}
        onSave={(name) =>
          actions.run({ kind: 'renameDocumentFolder', folderId: dialog.folder.id, name })
        }
        onClose={onClose}
      />
    );
  return (
    <NameDialog
      title={t('documents.dialog.renameDocument')}
      label={t('documents.dialog.name')}
      initial={documentLabel(dialog.document)}
      onSave={(title) =>
        actions.run({ kind: 'updateDocument', documentId: dialog.document.id, changes: { title } })
      }
      onClose={onClose}
    />
  );
}

/**
 * Библиотека документов проекта (ТЗ, раздел 6А): папки и документы деревом, создание,
 * переименование, значки, перенос (меню и мышью) и корзина. Документ открывается на весь экран.
 */
export function DocumentLibrary(props: DocumentLibraryProps) {
  const { data, actions, index, onOpen, onPlace, onClose } = props;
  const [deleting, setDeleting] = useState<{ document: MarkdownDocument; count: number } | null>(
    null,
  );
  const remove = (document: MarkdownDocument) => {
    const run = () => actions.run({ kind: 'deleteDocument', documentId: document.id });
    props.countPlacements(document.id).then(
      (count) => {
        if (count === 0) run();
        else setDeleting({ document, count });
      },
      (error: unknown) => {
        // Удалённое лежит в корзине 30 дней — без подсчёта всё равно безопасно удалить.
        console.error('Не удалось проверить доски документа', error);
        run();
      },
    );
  };
  const [sort, setSort] = useState<LibrarySort>('title');
  const [query, setQuery] = useState('');
  const needle = normalizeName(query);
  const [tagName, setTagName] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const { facts } = useDocumentFacts(index, data, tagName !== null);
  const tags = useTags();
  const tree = useMemo(() => {
    const matches = (document: MarkdownDocument) =>
      [
        documentLabel(document),
        ...Object.keys(document.aliases).filter((name) => document.aliases[name]),
      ].some((name) => normalizeName(name).includes(needle)) &&
      (tagName === null || documentHasTag(document, facts.get(document.id), tagName, tags));
    return buildLibrary(
      data.folders,
      data.documents,
      sort,
      needle === '' && tagName === null ? null : matches,
    );
  }, [data, sort, tagName, facts, tags, needle]);
  const trash = useMemo(() => libraryTrash(data.folders, data.documents), [data]);
  const expand = (folderId: DocumentFolderId) => {
    setExpanded((current) => new Set([...current, folderId]));
  };
  const { drag, begin } = useLibraryDrag({ folders: data.folders, run: actions.run, expand });
  const popups = useLibraryPopups({
    folders: data.folders,
    actions,
    open: onOpen,
    place: onPlace,
    expand,
    remove,
    duplicate: props.onDuplicate,
    exportFile: props.onExport,
  });
  const handlers: RowHandlers = {
    expanded,
    active: props.active,
    filtering: needle !== '' || tagName !== null,
    onToggle: (folder) => {
      const next = new Set(expanded);
      if (!next.delete(folder.id)) next.add(folder.id);
      setExpanded(next);
    },
    onOpen: (document) => {
      onOpen(document.id);
    },
    onFolderMenu: popups.folderMenuAt,
    onDocumentMenu: popups.documentMenuAt,
    onDragStart: begin,
    dropTarget: drag?.target,
  };
  const create = () => {
    const id = actions.createDocument(null);
    if (id !== null) onOpen(id);
  };
  return (
    <aside
      {...OWN_KEYS}
      className={cx(
        drag === null ? styles.library : styles.libraryDragging,
        props.docked && styles.docked,
      )}
      aria-label={t('documents.library.title')}
      {...{ [DROP_ATTRIBUTE]: '' }}
    >
      <header className={styles.header}>
        <span className={styles.title}>{t('documents.library.title')}</span>
        <ImportButton onImport={props.onImport} />
        {props.toggleDock !== null && (
          <Button
            variant="ghost"
            aria-label={t(props.docked ? 'documents.library.unpin' : 'documents.library.pin')}
            title={t(props.docked ? 'documents.library.unpin' : 'documents.library.pin')}
            pressed={props.docked}
            onClick={props.toggleDock}
          >
            <Icon name="pin" size={18} />
          </Button>
        )}
        <Button
          variant="ghost"
          aria-label={t('common.close')}
          title={t('common.close')}
          onClick={onClose}
        >
          {props.docked ? '×' : t('common.close')}
        </Button>
      </header>
      <LibraryNameFilter value={query} onChange={setQuery} />
      <LibraryToolbar
        docked={props.docked}
        sort={sort}
        onSort={setSort}
        tag={tagName}
        onTag={setTagName}
        onCreate={create}
        onNewFolder={() => {
          popups.setDialog({ kind: 'newFolder', parentId: null });
        }}
      />
      {tree.length === 0 ? (
        <p className={styles.empty}>
          {t(
            needle === '' && tagName === null ? 'documents.library.empty' : 'documents.find.empty',
          )}
        </p>
      ) : (
        <LibraryRows nodes={tree} depth={0} handlers={handlers} />
      )}
      <RootDropZone drag={drag} />
      <DragGhost drag={drag} />
      <LibraryTrash
        trash={trash}
        onRestoreFolder={(folder) =>
          actions.run({ kind: 'restoreDocumentFolder', folderId: folder.id })
        }
        onRestoreDocument={(document) =>
          actions.run({ kind: 'restoreDocument', documentId: document.id })
        }
      />
      {popups.menu !== null && (
        <Menu
          title={popups.menu.title}
          closeLabel={t('common.close')}
          entries={popups.menu.entries}
          position={popups.menu.position}
          onClose={() => {
            popups.setMenu(null);
          }}
        />
      )}
      {deleting !== null && (
        <DeleteDocumentDialog
          document={deleting.document}
          count={deleting.count}
          onConfirm={() => {
            actions.run({ kind: 'deleteDocument', documentId: deleting.document.id });
          }}
          onClose={() => {
            setDeleting(null);
          }}
        />
      )}
      {popups.dialog !== null && (
        <LibraryDialogView
          dialog={popups.dialog}
          actions={actions}
          onClose={() => {
            popups.setDialog(null);
          }}
        />
      )}
    </aside>
  );
}
