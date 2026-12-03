import {
  folderLookup,
  isDocumentInTrash,
  isFolderInTrash,
  wouldCreateCycle,
  type DocumentFolder,
  type DocumentFolderId,
  type MarkdownDocument,
} from '../../../core';

/** Дерево библиотеки документов для показа (ТЗ, раздел 6А): папки, затем документы. */

export type LibrarySort = 'title' | 'updated';

export type LibraryNode =
  | {
      readonly kind: 'folder';
      readonly folder: DocumentFolder;
      readonly children: readonly LibraryNode[];
      /** Документов внутри, со всеми вложенными папками. */
      readonly count: number;
    }
  | { readonly kind: 'document'; readonly document: MarkdownDocument };

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });

function sortDocuments(documents: MarkdownDocument[], sort: LibrarySort): MarkdownDocument[] {
  return documents.sort((a, b) =>
    sort === 'updated'
      ? b.updatedAt - a.updatedAt || byName(a.title, b.title)
      : byName(a.title, b.title) || a.createdAt - b.createdAt,
  );
}

/**
 * Живые папки и документы деревом. Запись с пропавшей папкой (удалена окончательно
 * на другом устройстве) показывается в корне, а не теряется.
 */
export function buildLibrary(
  folders: readonly DocumentFolder[],
  documents: readonly MarkdownDocument[],
  sort: LibrarySort,
  /** Фильтр (например, по тегу): тогда пустые папки не показываются. */
  matches: ((document: MarkdownDocument) => boolean) | null = null,
): LibraryNode[] {
  const lookup = folderLookup(folders);
  const live = folders.filter((folder) => !isFolderInTrash(folder.id, lookup));
  const liveIds = new Set(live.map((folder) => folder.id));
  const parentOf = (id: DocumentFolderId | null) => (id !== null && liveIds.has(id) ? id : null);
  const visibleDocuments = documents.filter(
    (document) => !isDocumentInTrash(document, lookup) && (matches === null || matches(document)),
  );
  const build = (parent: DocumentFolderId | null, seen: ReadonlySet<string>): LibraryNode[] => {
    const childFolders = live
      .filter((folder) => parentOf(folder.parentId) === parent && !seen.has(folder.id))
      .sort((a, b) => byName(a.name, b.name));
    const folderNodes = childFolders
      .map((folder): LibraryNode & { kind: 'folder' } => {
        const children = build(folder.id, new Set([...seen, folder.id]));
        return { kind: 'folder', folder, children, count: countDocuments(children) };
      })
      .filter((node) => matches === null || node.count > 0);
    const docs = sortDocuments(
      visibleDocuments.filter((document) => parentOf(document.folderId) === parent),
      sort,
    );
    return [...folderNodes, ...docs.map((document) => ({ kind: 'document' as const, document }))];
  };
  return build(null, new Set());
}

function countDocuments(nodes: readonly LibraryNode[]): number {
  return nodes.reduce((sum, node) => sum + (node.kind === 'folder' ? node.count : 1), 0);
}

export interface LibraryTrash {
  readonly folders: readonly DocumentFolder[];
  readonly documents: readonly MarkdownDocument[];
}

/** Удалённое напрямую (не вместе с папкой), новое сверху — его можно восстановить. */
export function libraryTrash(
  folders: readonly DocumentFolder[],
  documents: readonly MarkdownDocument[],
): LibraryTrash {
  const newest = (a: { deletedAt: number | null }, b: { deletedAt: number | null }) =>
    (b.deletedAt ?? 0) - (a.deletedAt ?? 0);
  return {
    folders: folders.filter((folder) => folder.deletedAt !== null).sort(newest),
    documents: documents.filter((document) => document.deletedAt !== null).sort(newest),
  };
}

export interface FolderOption {
  readonly id: DocumentFolderId | null;
  /** Путь от корня: «Мир / Города». Пустой — корень библиотеки. */
  readonly path: readonly string[];
}

/**
 * Куда можно перенести: корень и живые папки, кроме самой переносимой папки и её вложенных.
 * Порядок — обход дерева, чтобы вложенные шли сразу за родителем.
 */
export function folderOptions(
  folders: readonly DocumentFolder[],
  moving: DocumentFolderId | null = null,
): FolderOption[] {
  const tree = buildLibrary(folders, [], 'title');
  const lookup = folderLookup(folders);
  const options: FolderOption[] = [{ id: null, path: [] }];
  const walk = (nodes: readonly LibraryNode[], path: readonly string[]): void => {
    for (const node of nodes) {
      if (node.kind !== 'folder') continue;
      const id = node.folder.id;
      if (moving !== null && (id === moving || wouldCreateCycle(moving, id, lookup.parentOf)))
        continue;
      const nextPath = [...path, node.folder.name];
      options.push({ id, path: nextPath });
      walk(node.children, nextPath);
    }
  };
  walk(tree, []);
  return options;
}
