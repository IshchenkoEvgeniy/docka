import { describe, expect, it } from 'vitest';
import type { DocumentFolder, DocumentFolderId, DocumentId } from '../../../core';
import { dropCommand, dropFolderOf, type DragItem } from './libraryDrop';

const id = (value: string) => value as DocumentFolderId; // id в тестах заведомо корректные

const folder = (
  folderId: string,
  parentId: string | null = null,
  deletedAt: number | null = null,
): DocumentFolder => ({
  id: id(folderId),
  name: folderId,
  parentId: parentId === null ? null : id(parentId),
  createdAt: 1,
  updatedAt: 1,
  deletedAt,
});

// мир → города → столица; сюжет; старое (в корзине)
const folders = [
  folder('world'),
  folder('cities', 'world'),
  folder('capital', 'cities'),
  folder('plot'),
  folder('old', null, 5),
];

const documentIn = (folderId: string | null): DragItem => ({
  kind: 'document',
  id: 'doc-1' as DocumentId, // id в тестах заведомо корректные
  folderId: folderId === null ? null : id(folderId),
});

const folderItem = (folderId: string, parentId: string | null): DragItem => ({
  kind: 'folder',
  id: id(folderId),
  parentId: parentId === null ? null : id(parentId),
});

describe('перенос в библиотеке перетаскиванием', () => {
  it('документ — в папку, в корень; на своё место — ничего', () => {
    expect(dropCommand(documentIn(null), id('plot'), folders)).toEqual({
      kind: 'moveDocument',
      documentId: 'doc-1',
      folderId: 'plot',
    });
    expect(dropCommand(documentIn('plot'), null, folders)).toMatchObject({ folderId: null });
    expect(dropCommand(documentIn('plot'), id('plot'), folders)).toBeNull();
  });

  it('в папку из корзины и в пропавшую папку бросить нельзя', () => {
    expect(dropCommand(documentIn(null), id('old'), folders)).toBeNull();
    expect(dropCommand(documentIn(null), id('missing'), folders)).toBeNull();
  });

  it('папку нельзя бросить в саму себя и во вложенную', () => {
    const world = folderItem('world', null);
    expect(dropCommand(world, id('world'), folders)).toBeNull();
    expect(dropCommand(world, id('capital'), folders)).toBeNull();
    expect(dropCommand(world, id('plot'), folders)).toEqual({
      kind: 'moveDocumentFolder',
      folderId: 'world',
      parentId: 'plot',
    });
  });

  it('вложенная папка выносится в корень, на прежнего родителя — ничего', () => {
    const cities = folderItem('cities', 'world');
    expect(dropCommand(cities, null, folders)).toMatchObject({ parentId: null });
    expect(dropCommand(cities, id('world'), folders)).toBeNull();
  });

  it('пустое значение места — корень библиотеки', () => {
    expect(dropFolderOf('')).toBeNull();
    expect(dropFolderOf('plot')).toBe('plot');
  });
});
