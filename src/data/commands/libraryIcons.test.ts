import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  DocumentFolderSchema,
  DocumentSchema,
  createManualClock,
  createSequentialIdGenerator,
  normalizeLibraryIcon,
  type DocumentFolderId,
  type DocumentId,
  type ProjectCommand,
} from '../../core';
import {
  DOCUMENTS_MAP,
  DOCUMENT_FOLDERS_MAP,
  readDocumentFolders,
  readDocuments,
} from '../projectDocument';
import { executeProjectCommand } from './projectCommands';
import { createUndoHistory } from './undo';

/** Значки документов и папок библиотеки (ADR 0016). */

function setup(doc = new Y.Doc(), prefix = 'icon') {
  const environment = { clock: createManualClock(1000), ids: createSequentialIdGenerator(prefix) };
  const run = (command: ProjectCommand) => executeProjectCommand(doc, command, environment);
  const created = (command: ProjectCommand): string => {
    const result = run(command);
    if (!result.ok || result.value.createdId === undefined) throw new Error('не создано');
    return result.value.createdId;
  };
  return {
    doc,
    run,
    folder: (name: string) =>
      created({ kind: 'createDocumentFolder', parentId: null, name }) as DocumentFolderId, // id новой папки
    document: (title: string) =>
      created({ kind: 'createDocument', folderId: null, title }) as DocumentId, // id нового документа
    read: (id: string) => readDocuments(doc).items.find((item) => item.id === id),
    readFolder: (id: string) => readDocumentFolders(doc).items.find((item) => item.id === id),
  };
}

describe('значки библиотеки документов', () => {
  it('берётся первый видимый символ, эмодзи из нескольких кодовых точек — целиком', () => {
    expect(normalizeLibraryIcon('  🧙‍♂️ маг')).toBe('🧙‍♂️');
    expect(normalizeLibraryIcon('🇷🇺')).toBe('🇷🇺');
    expect(normalizeLibraryIcon('Ж')).toBe('Ж');
    expect(normalizeLibraryIcon('   ')).toBe('');
  });

  it('старые записи без значка читаются, значок длиннее предела отклоняется', () => {
    const base = { id: 'document1', title: 'x', folderId: null, tags: {}, aliases: {} };
    const times = { createdAt: 1, updatedAt: 1, deletedAt: null };
    expect(DocumentSchema.safeParse({ ...base, ...times }).success).toBe(true);
    expect(DocumentSchema.safeParse({ ...base, ...times, icon: 'x'.repeat(33) }).success).toBe(
      false,
    );
    const folder = { id: 'folder01', name: 'Мир', parentId: null, ...times, icon: '🌍' };
    expect(DocumentFolderSchema.safeParse(folder).success).toBe(true);
  });

  it('значок документа ставится и убирается, название не становится псевдонимом', () => {
    const { run, document, read } = setup();
    const id = document('Гаррет');
    expect(run({ kind: 'updateDocument', documentId: id, changes: { icon: '🗡️ меч' } }).ok).toBe(
      true,
    );
    expect(read(id)).toMatchObject({ icon: '🗡️', title: 'Гаррет', aliases: {} });
    run({ kind: 'updateDocument', documentId: id, changes: { icon: '' } });
    expect(read(id)?.icon).toBe('');
  });

  it('значок папки — одна команда и один шаг отмены', () => {
    const { doc, run, folder, readFolder } = setup();
    const id = folder('Локации');
    const history = createUndoHistory(doc, [DOCUMENTS_MAP, DOCUMENT_FOLDERS_MAP]);
    expect(run({ kind: 'setDocumentFolderIcon', folderId: id, icon: '🏰' }).ok).toBe(true);
    expect(readFolder(id)?.icon).toBe('🏰');
    history.undo();
    expect(readFolder(id)?.icon).toBeUndefined();
    history.destroy();
    const missing = 'missing' as DocumentFolderId; // заведомо несуществующая папка
    expect(run({ kind: 'setDocumentFolderIcon', folderId: missing, icon: '🏰' }).ok).toBe(false);
  });

  it('значок с одного устройства и переименование с другого сливаются', () => {
    const pc = setup(new Y.Doc(), 'pc');
    const id = pc.folder('Сюжет');
    const phone = setup(new Y.Doc(), 'phone');
    Y.applyUpdate(phone.doc, Y.encodeStateAsUpdate(pc.doc));
    pc.run({ kind: 'setDocumentFolderIcon', folderId: id, icon: '📜' });
    phone.run({ kind: 'renameDocumentFolder', folderId: id, name: 'Квесты' });
    Y.applyUpdate(pc.doc, Y.encodeStateAsUpdate(phone.doc));
    Y.applyUpdate(phone.doc, Y.encodeStateAsUpdate(pc.doc));
    expect(pc.readFolder(id)).toMatchObject({ icon: '📜', name: 'Квесты' });
    expect(phone.readFolder(id)).toEqual(pc.readFolder(id));
  });
});
