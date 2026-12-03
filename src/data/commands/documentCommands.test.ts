import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  TRASH_RETENTION_MS,
  createManualClock,
  createSequentialIdGenerator,
  folderLookup,
  isDocumentInTrash,
  type DocumentFolderId,
  type DocumentId,
  type ProjectCommand,
} from '../../core';
import { purgeDocuments } from '../documentPurge';
import {
  DOCUMENTS_MAP,
  DOCUMENT_FOLDERS_MAP,
  readDocumentFolders,
  readDocuments,
} from '../projectDocument';
import { executeProjectCommand } from './projectCommands';
import { createUndoHistory } from './undo';

function setup(doc = new Y.Doc(), prefix = 'doc') {
  const clock = createManualClock(1000);
  const environment = { clock, ids: createSequentialIdGenerator(prefix) };
  const run = (command: ProjectCommand) => executeProjectCommand(doc, command, environment);
  const created = (command: ProjectCommand): string => {
    const result = run(command);
    if (!result.ok || result.value.createdId === undefined) throw new Error('не создано');
    return result.value.createdId;
  };
  const folder = (name: string, parentId: DocumentFolderId | null = null) =>
    created({ kind: 'createDocumentFolder', parentId, name }) as DocumentFolderId; // id новой папки
  const document = (title: string, folderId: DocumentFolderId | null = null) =>
    created({ kind: 'createDocument', folderId, title }) as DocumentId; // id нового документа
  const read = (id: string) => readDocuments(doc).items.find((item) => item.id === id);
  const readFolder = (id: string) => readDocumentFolders(doc).items.find((item) => item.id === id);
  const inTrash = (id: string) => {
    const record = read(id);
    if (record === undefined) throw new Error('нет документа');
    return isDocumentInTrash(record, folderLookup(readDocumentFolders(doc).items));
  };
  return { doc, clock, run, folder, document, read, readFolder, inTrash };
}

describe('документы и папки', () => {
  it('документ создаётся в корне и в папке с пустыми тегами и псевдонимами', () => {
    const { folder, document, read } = setup();
    const plot = folder('Сюжет');
    const id = document('  Акт 1  ', plot);
    expect(read(id)).toMatchObject({ title: 'Акт 1', folderId: plot, tags: {}, aliases: {} });
    expect(read(document('Заметки'))?.folderId).toBeNull();
  });

  it('нельзя создать документ в несуществующей или удалённой папке', () => {
    const { run, folder } = setup();
    const missing = 'missing-folder' as DocumentFolderId; // заведомо несуществующая
    expect(run({ kind: 'createDocument', folderId: missing, title: 'x' }).ok).toBe(false);
    const gone = folder('Старое');
    run({ kind: 'deleteDocumentFolder', folderId: gone });
    expect(run({ kind: 'createDocument', folderId: gone, title: 'x' }).ok).toBe(false);
  });

  it('переименование, перенос между папками и в корень', () => {
    const { run, folder, document, read } = setup();
    const a = folder('А');
    const b = folder('Б');
    const id = document('Черновик', a);
    expect(run({ kind: 'updateDocument', documentId: id, changes: { title: ' ГДД ' } }).ok).toBe(
      true,
    );
    expect(run({ kind: 'moveDocument', documentId: id, folderId: b }).ok).toBe(true);
    expect(read(id)).toMatchObject({ title: 'ГДД', folderId: b });
    run({ kind: 'moveDocument', documentId: id, folderId: null });
    expect(read(id)?.folderId).toBeNull();
  });

  it('папку нельзя положить в саму себя или в свою вложенную', () => {
    const { run, folder, readFolder } = setup();
    const world = folder('Мир');
    const cities = folder('Города', world);
    expect(run({ kind: 'moveDocumentFolder', folderId: world, parentId: cities }).ok).toBe(false);
    expect(run({ kind: 'moveDocumentFolder', folderId: world, parentId: world }).ok).toBe(false);
    expect(run({ kind: 'moveDocumentFolder', folderId: cities, parentId: null }).ok).toBe(true);
    expect(readFolder(cities)?.parentId).toBeNull();
    expect(run({ kind: 'renameDocumentFolder', folderId: world, name: '  ' }).ok).toBe(false);
  });

  it('удалённая папка прячет вложенное; документ восстанавливается в корень', () => {
    const { run, folder, document, read, inTrash } = setup();
    const world = folder('Мир');
    const cities = folder('Города', world);
    const capital = document('Столица', cities);
    run({ kind: 'deleteDocumentFolder', folderId: world });
    expect(inTrash(capital)).toBe(true);
    expect(run({ kind: 'restoreDocument', documentId: capital }).ok).toBe(true);
    expect(read(capital)?.folderId).toBeNull();
    expect(inTrash(capital)).toBe(false);
  });

  it('папка восстанавливается в корень, если папка выше всё ещё в корзине', () => {
    const { run, folder, readFolder } = setup();
    const world = folder('Мир');
    const cities = folder('Города', world);
    run({ kind: 'deleteDocumentFolder', folderId: cities });
    run({ kind: 'deleteDocumentFolder', folderId: world });
    run({ kind: 'restoreDocumentFolder', folderId: cities });
    expect(readFolder(cities)).toMatchObject({ parentId: null, deletedAt: null });
  });

  it('каждая команда — один шаг отмены', () => {
    const { doc, run, document, read } = setup();
    const history = createUndoHistory(doc, [DOCUMENTS_MAP, DOCUMENT_FOLDERS_MAP]);
    const id = document('Сюжет');
    run({ kind: 'deleteDocument', documentId: id });
    history.undo();
    expect(read(id)?.deletedAt).toBeNull();
    history.undo();
    expect(read(id)).toBeUndefined();
    history.destroy();
  });

  it('перенос на одном устройстве и переименование на другом сливаются', () => {
    const pc = setup(new Y.Doc(), 'pc');
    const folderId = pc.folder('Сюжет');
    const id = pc.document('Черновик');
    const phone = setup(new Y.Doc(), 'phone');
    Y.applyUpdate(phone.doc, Y.encodeStateAsUpdate(pc.doc));
    pc.run({ kind: 'moveDocument', documentId: id, folderId });
    phone.run({ kind: 'updateDocument', documentId: id, changes: { title: 'Акт 1' } });
    Y.applyUpdate(pc.doc, Y.encodeStateAsUpdate(phone.doc));
    Y.applyUpdate(phone.doc, Y.encodeStateAsUpdate(pc.doc));
    expect(pc.read(id)).toMatchObject({ title: 'Акт 1', folderId });
    expect(phone.read(id)).toEqual(pc.read(id));
  });
});

describe('очистка корзины документов', () => {
  it('через 30 дней удаляются папка со вложенными и документы в ней', () => {
    const { doc, clock, run, folder, document, read, readFolder } = setup();
    const world = folder('Мир');
    const cities = folder('Города', world);
    const capital = document('Столица', cities);
    const kept = document('Сюжет');
    const removed = document('Старое');
    run({ kind: 'deleteDocumentFolder', folderId: world });
    run({ kind: 'deleteDocument', documentId: removed });
    expect(purgeDocuments(doc, clock.now() + TRASH_RETENTION_MS - 1)).toEqual([]);
    const purged = purgeDocuments(doc, clock.now() + TRASH_RETENTION_MS);
    expect(purged.sort()).toEqual([capital, removed].sort());
    expect(readFolder(world)).toBeUndefined();
    expect(readFolder(cities)).toBeUndefined();
    expect(read(kept)).toBeDefined();
  });
});
