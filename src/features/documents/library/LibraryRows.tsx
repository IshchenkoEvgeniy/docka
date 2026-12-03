import type { CSSProperties } from 'react';
import type { DocumentFolder, MarkdownDocument } from '../../../core';
import { t } from '../../../i18n';
import { Icon } from '../../../ui';
import { documentLabel } from './libraryMenus';
import type { LibraryNode } from './libraryModel';
import styles from './Library.module.css';

export interface RowHandlers {
  readonly expanded: ReadonlySet<string>;
  readonly onToggle: (folder: DocumentFolder) => void;
  readonly onOpen: (document: MarkdownDocument) => void;
  /** Меню «⋯» в точке нажатия. */
  readonly onFolderMenu: (folder: DocumentFolder, at: { x: number; y: number }) => void;
  readonly onDocumentMenu: (document: MarkdownDocument, at: { x: number; y: number }) => void;
}

const indent = (depth: number) => ({ '--depth': depth }) as CSSProperties; // CSS-переменная отступа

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
  const open = handlers.expanded.has(node.folder.id);
  const name = node.folder.name;
  return (
    <li>
      <div className={styles.row} style={indent(depth)}>
        <button
          type="button"
          className={styles.rowMain}
          aria-expanded={open}
          aria-label={t(open ? 'documents.library.collapse' : 'documents.library.expand', { name })}
          onClick={() => {
            handlers.onToggle(node.folder);
          }}
        >
          <span className={open ? styles.chevronOpen : styles.chevron}>
            <Icon name="chevronDown" size={16} />
          </span>
          <Icon name="folder" size={18} />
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
    <li>
      <div className={styles.row} style={indent(depth)}>
        <button
          type="button"
          className={styles.rowMain}
          onClick={() => {
            handlers.onOpen(document);
          }}
        >
          <span className={styles.chevronSpace} />
          <Icon name="document" size={18} />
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
