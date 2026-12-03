import { describe, expect, it } from 'vitest';
import type { DocumentFolder, DocumentFolderId, DocumentId, MarkdownDocument } from '../../../core';
import { buildLibrary, folderOptions, libraryTrash, type LibraryNode } from './libraryModel';

const folder = (
  id: string,
  name: string,
  parentId: string | null = null,
  deletedAt: number | null = null,
): DocumentFolder => ({
  id: id as DocumentFolderId, // id в тестах заведомо корректные
  name,
  parentId: parentId as DocumentFolderId | null,
  createdAt: 1,
  updatedAt: 1,
  deletedAt,
});

const document = (
  id: string,
  title: string,
  folderId: string | null = null,
  extra: Partial<MarkdownDocument> = {},
): MarkdownDocument => ({
  id: id as DocumentId, // id в тестах заведомо корректные
  title,
  folderId: folderId as DocumentFolderId | null,
  tags: {},
  aliases: {},
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  ...extra,
});

/** Дерево строками «папка/документ» с отступами — так проще сравнивать. */
function outline(nodes: readonly LibraryNode[], depth = 0): string[] {
  return nodes.flatMap((node) =>
    node.kind === 'folder'
      ? [
          `${'  '.repeat(depth)}[${node.folder.name}] ${String(node.count)}`,
          ...outline(node.children, depth + 1),
        ]
      : [`${'  '.repeat(depth)}${node.document.title}`],
  );
}

const FOLDERS = [
  folder('folder-world', 'Мир'),
  folder('folder-cities', 'Города', 'folder-world'),
  folder('folder-plot', 'Сюжет'),
];

describe('дерево библиотеки', () => {
  it('папки по алфавиту, затем документы; счётчик — со вложенными', () => {
    const docs = [
      document('doc-00001', 'Столица', 'folder-cities'),
      document('doc-00002', 'Акт 1', 'folder-plot'),
      document('doc-00003', 'Заметки'),
      document('doc-00004', 'ГДД'),
    ];
    expect(outline(buildLibrary(FOLDERS, docs, 'title'))).toEqual([
      '[Мир] 1',
      '  [Города] 1',
      '    Столица',
      '[Сюжет] 1',
      '  Акт 1',
      'ГДД',
      'Заметки',
    ]);
  });

  it('сортировка по дате: новое сверху', () => {
    const docs = [
      document('doc-00001', 'Старый', null, { updatedAt: 1 }),
      document('doc-00002', 'Новый', null, { updatedAt: 5 }),
    ];
    expect(outline(buildLibrary([], docs, 'updated'))).toEqual(['Новый', 'Старый']);
  });

  it('удалённая папка прячет вложенное; документ без папки — в корне', () => {
    const folders = [
      folder('folder-world', 'Мир', null, 10),
      folder('folder-cities', 'Города', 'folder-world'),
    ];
    const docs = [
      document('doc-00001', 'Столица', 'folder-cities'),
      document('doc-00002', 'Потерянный', 'folder-missing'),
      document('doc-00003', 'Удалённый', null, { deletedAt: 3 }),
    ];
    expect(outline(buildLibrary(folders, docs, 'title'))).toEqual(['Потерянный']);
  });

  it('цикл папок от правок двух устройств не зацикливает дерево', () => {
    const folders = [folder('folder-a1', 'А', 'folder-b1'), folder('folder-b1', 'Б', 'folder-a1')];
    expect(() => buildLibrary(folders, [], 'title')).not.toThrow();
  });
});

describe('корзина библиотеки', () => {
  it('только удалённое напрямую, новое сверху', () => {
    const folders = [
      folder('folder-old', 'Старая', null, 1),
      folder('folder-new', 'Новая', null, 9),
    ];
    const docs = [
      document('doc-00001', 'В папке', 'folder-old'),
      document('doc-00002', 'Сам', null, { deletedAt: 5 }),
    ];
    const trash = libraryTrash(folders, docs);
    expect(trash.folders.map((item) => item.name)).toEqual(['Новая', 'Старая']);
    expect(trash.documents.map((item) => item.title)).toEqual(['Сам']);
  });
});

describe('куда перенести', () => {
  it('корень и папки обходом дерева', () => {
    expect(folderOptions(FOLDERS).map((option) => option.path.join(' / '))).toEqual([
      '',
      'Мир',
      'Мир / Города',
      'Сюжет',
    ]);
  });

  it('папку нельзя перенести в саму себя и во вложенные', () => {
    const options = folderOptions(FOLDERS, 'folder-world' as DocumentFolderId); // id из FOLDERS
    expect(options.map((option) => option.path.join(' / '))).toEqual(['', 'Сюжет']);
  });
});
