import type { CSSProperties, PointerEvent } from 'react';
import type { DocumentFolder, DocumentFolderId, DocumentId, MarkdownDocument } from '../../../core';
import { t } from '../../../i18n';
import { Icon } from '../../../ui';
import { LibraryIcon } from './LibraryIcon';
import { DROP_ATTRIBUTE, type DragItem } from './libraryDrop';
import { documentLabel } from './libraryMenus';
import type { LibraryNode } from './libraryModel';
import styles from './Library.module.css';

export interface RowHandlers {
  readonly expanded: ReadonlySet<string>;
  readonly filtering: boolean;
  readonly active: DocumentId | null;
  readonly onToggle: (folder: DocumentFolder) => void;
  readonly onOpen: (document: MarkdownDocument) => void;
  /** Меню «⋯» в точке нажатия. */
  readonly onFolderMenu: (folder: DocumentFolder, at: { x: number; y: number }) => void;
  readonly onDocumentMenu: (document: MarkdownDocument, at: { x: number; y: number }) => void;
  /** Нажатие, с которого может начаться перенос мышью. */
  readonly onDragStart: (item: DragItem, label: string, event: PointerEvent) => void;
  /** Папка под переносом (её строка подсвечивается); null — корень, undefined — нет. */
  readonly dropTarget: DocumentFolderId | null | undefined;
}

const indent = (depth: number) => ({ '--depth': depth }) as CSSProperties; // CSS-переменная отступа

/** Атрибут места переноса: строка папки — сама папка, строка документа — его папка. */
const dropPlace = (folderId: DocumentFolderId | null) => ({ [DROP_ATTRIBUTE]: folderId ?? '' });

function MoreButton({
  label,
  onPick,
}: {
  label: string;
  onPick: (at: { x: number; y: number }) => void;
}) {
  return (
    <button
      type="button"
      className={styles.more}
      aria-label={t('documents.library.more', { name: label })}
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        onPick({ x: box.left, y: box.bottom });
      }}
    >
      <Icon name="more" size={20} />
    </button>
  );
}

function FolderRow({
  node,
  depth,
  handlers,
}: {
  node: Extract<LibraryNode, { kind: 'folder' }>;
  depth: number;
  handlers: RowHandlers;
}) {
  const open = handlers.filtering || handlers.expanded.has(node.folder.id);
  const { folder } = node;
  const name = folder.name;
  const target = handlers.dropTarget === folder.id;
  return (
    <li className={styles.folderItem} style={indent(depth)}>
      <div className={target ? styles.rowDropTarget : styles.row} {...dropPlace(folder.id)}>
        <button
          type="button"
          className={styles.rowMain}
          aria-expanded={open}
          onPointerDown={(event) => {
            const item = { kind: 'folder', id: folder.id, parentId: folder.parentId } as const;
            handlers.onDragStart(item, name, event);
          }}
          aria-label={t(open ? 'documents.library.collapse' : 'documents.library.expand', { name })}
          onClick={() => {
            handlers.onToggle(node.folder);
          }}
        >
          <span className={open ? styles.chevronOpen : styles.chevron}>
            <Icon name="chevronDown" size={16} />
          </span>
          <LibraryIcon icon={node.folder.icon} fallback="folder" />
          <span className={styles.rowTitle}>{name}</span>
          <span className={styles.count}>{node.count}</span>
        </button>
        <MoreButton
          label={name}
          onPick={(at) => {
            handlers.onFolderMenu(node.folder, at);
          }}
        />
      </div>
      {open && <LibraryRows nodes={node.children} depth={depth + 1} handlers={handlers} />}
    </li>
  );
}

function DocumentRow({
  document,
  depth,
  handlers,
}: {
  document: MarkdownDocument;
  depth: number;
  handlers: RowHandlers;
}) {
  const title = documentLabel(document);
  return (
    <li className={styles.documentItem} style={indent(depth)}>
      <div className={styles.row} {...dropPlace(document.folderId)}>
        <button
          type="button"
          className={styles.rowMain}
          aria-current={handlers.active === document.id ? 'page' : undefined}
          onPointerDown={(event) => {
            const item = {
              kind: 'document',
              id: document.id,
              folderId: document.folderId,
            } as const;
            handlers.onDragStart(item, title, event);
          }}
          onClick={() => {
            handlers.onOpen(document);
          }}
        >
          <span className={styles.chevronSpace} />
          <LibraryIcon icon={document.icon} fallback="document" />
          <span className={styles.rowTitle}>{title}</span>
        </button>
        <MoreButton
          label={title}
          onPick={(at) => {
            handlers.onDocumentMenu(document, at);
          }}
        />
      </div>
    </li>
  );
}

/** Папки и документы библиотеки деревом; вложенные папки раскрываются по нажатию. */
export function LibraryRows({
  nodes,
  depth,
  handlers,
}: {
  nodes: readonly LibraryNode[];
  depth: number;
  handlers: RowHandlers;
}) {
  return (
    <ul className={styles.rows}>
      {nodes.map((node) =>
        node.kind === 'folder' ? (
          <FolderRow key={node.folder.id} node={node} depth={depth} handlers={handlers} />
        ) : (
          <DocumentRow
            key={node.document.id}
            document={node.document}
            depth={depth}
            handlers={handlers}
          />
        ),
      )}
    </ul>
  );
}
