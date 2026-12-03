import {
  folderLookup,
  isBoardInTrash,
  isDocumentInTrash,
  type Board,
  type BoardId,
  type DocumentFolder,
  type DocumentFolderId,
  type DocumentId,
  type MarkdownDocument,
} from '../../core';
import { safeFileName } from '../export';

/** Пути файлов в папке экспорта без совпадений (без учёта регистра — как в Windows и Android). */
function uniquePaths() {
  const used = new Set<string>();
  return (directory: string, name: string): string => {
    let candidate = `${directory}${name}.md`;
    for (let copy = 2; used.has(candidate.toLowerCase()); copy++)
      candidate = `${directory}${name} (${String(copy)}).md`;
    used.add(candidate.toLowerCase());
    return candidate;
  };
}

/** Живые доски: корневая первой, остальные по названию. */
export function liveBoards(boards: readonly Board[]): Board[] {
  const byId = new Map(boards.map((board) => [board.id, board]));
  return boards
    .filter(
      (board) =>
        !isBoardInTrash(
          board.id,
          (id) => byId.get(id)?.parentId,
          (id) => byId.get(id)?.deletedAt,
        ),
    )
    .sort(
      (left, right) =>
        Number(left.parentId !== null) - Number(right.parentId !== null) ||
        left.title.localeCompare(right.title),
    );
}

/** Папка документа в экспорте: «Мир/Города/» по папкам библиотеки. */
function folderPath(folders: ReadonlyMap<string, DocumentFolder>, id: DocumentFolderId | null) {
  const names: string[] = [];
  for (let current = id; current !== null;) {
    const folder = folders.get(current);
    if (folder === undefined || names.length > folders.size) break;
    names.unshift(safeFileName(folder.name, folder.id));
    current = folder.parentId;
  }
  return names.map((name) => `${name}/`).join('');
}

export interface ProjectFiles {
  /** Доски — файлами в корне папки. */
  readonly boards: ReadonlyMap<BoardId, string>;
  /** Документы — в папках, как в библиотеке. */
  readonly documents: ReadonlyMap<DocumentId, string>;
}

/**
 * Файл на каждую доску (в корне) и на каждый документ (в папках библиотеки). Доски и документы
 * в корзине не экспортируются; одинаковые названия различаются номером «(2)».
 */
export function projectFiles(
  boards: readonly Board[],
  documents: readonly MarkdownDocument[],
  folders: readonly DocumentFolder[],
  untitled: string,
): ProjectFiles {
  const allocate = uniquePaths();
  const boardPaths = new Map<BoardId, string>();
  for (const board of liveBoards(boards))
    boardPaths.set(board.id, allocate('', safeFileName(board.title, untitled)));
  const lookup = folderLookup(folders);
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const documentPaths = new Map<DocumentId, string>();
  const live = documents
    .filter((document) => !isDocumentInTrash(document, lookup))
    .sort((left, right) => left.title.localeCompare(right.title));
  for (const document of live)
    documentPaths.set(
      document.id,
      allocate(folderPath(byId, document.folderId), safeFileName(document.title, untitled)),
    );
  return { boards: boardPaths, documents: documentPaths };
}

/** Путь от файла до другого файла папки: из «Мир/Порт.md» к «assets/a.png» — «../assets/a.png». */
export function relativePath(from: string, to: string): string {
  const depth = from.split('/').length - 1;
  return `${'../'.repeat(depth)}${to}`;
}
