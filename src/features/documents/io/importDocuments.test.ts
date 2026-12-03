import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import type { DocumentFolderId, DocumentId } from '../../../core';
import { documentTextOf } from '../../../data';
import type { DocumentsSession } from '../useDocuments';
import { importDocuments, type ImportSource } from './importDocuments';

interface Created {
  readonly title: string;
  readonly folderId: DocumentFolderId | null;
  readonly doc: Y.Doc;
}

/** Сессия, которая только записывает созданные папки и документы. */
function fakeSession() {
  const folders: { id: DocumentFolderId; parentId: DocumentFolderId | null; name: string }[] = [];
  const documents = new Map<DocumentId, Created>();
  const session = {
    actions: {
      createDocument: (folderId: DocumentFolderId | null, title = '') => {
        const id = `doc-${String(documents.size + 1)}` as DocumentId; // id в тесте заведомо корректный
        documents.set(id, { title, folderId, doc: new Y.Doc() });
        return id;
      },
      createFolderId: (parentId: DocumentFolderId | null, name: string) => {
        const id = `folder-${String(folders.length + 1)}` as DocumentFolderId; // id в тесте заведомо корректный
        folders.push({ id, parentId, name });
        return id;
      },
    },
    project: {
      openText: (id: DocumentId) => Promise.resolve({ doc: documents.get(id)?.doc }),
    },
  } as unknown as DocumentsSession; // импорту нужны только actions и openText, они подделаны выше
  return { session, folders, documents };
}

const source = (path: string, content: string): ImportSource => ({
  path,
  file: new File([content], path.slice(path.lastIndexOf('/') + 1)),
});

describe('импорт документов', () => {
  it('папка Obsidian: папки библиотеки, текст, файлы по ссылкам; служебное пропускается', async () => {
    const { session, folders, documents } = fakeSession();
    const stored: string[] = [];
    const report = await importDocuments(
      session,
      [
        source('Хранилище/Мир/Порт.md', 'Карта ![[порт.png]] и ![[нет.png]]'),
        source('Хранилище/Сюжет.md', '[[Порт]] ![схема](img/схема.png)'),
        source('Хранилище/Мир/порт.png', 'png'),
        source('Хранилище/img/схема.png', 'png'),
        source('Хранилище/лишний.png', 'png'),
        source('Хранилище/.obsidian/app.md', '{}'),
      ],
      (file) => {
        stored.push(file.name);
        return Promise.resolve(`hash${String(stored.length)}.png`);
      },
    );
    expect(report).toEqual({ documents: 2, files: 2, missing: 1 });
    expect(stored).toEqual(['порт.png', 'схема.png']);
    expect(folders.map(({ name, parentId }) => [name, parentId])).toEqual([
      ['Хранилище', null],
      ['Мир', 'folder-1'],
    ]);
    const texts = [...documents.values()].map((item) => [
      item.title,
      item.folderId,
      documentTextOf(item.doc).toJSON(),
    ]);
    expect(texts).toEqual([
      ['Порт', 'folder-2', 'Карта ![порт.png](assets/hash1.png) и ![[нет.png]]'],
      ['Сюжет', 'folder-1', '[[Порт]] ![схема](assets/hash2.png)'],
    ]);
  });

  it('отдельные файлы — в корень библиотеки', async () => {
    const { session, folders, documents } = fakeSession();
    const report = await importDocuments(session, [source('Заметка.md', 'текст')], () =>
      Promise.resolve(null),
    );
    expect(report).toEqual({ documents: 1, files: 0, missing: 0 });
    expect(folders).toEqual([]);
    expect([...documents.values()][0]?.folderId).toBeNull();
  });
});
