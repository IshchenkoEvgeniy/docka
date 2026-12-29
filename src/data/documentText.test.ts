import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  TRASH_RETENTION_MS,
  createManualClock,
  createMemoryFileSystem,
  createSequentialIdGenerator,
  type DocumentId,
  type MemoryFileSystem,
} from '../core';
import { LOCAL_ORIGIN, executeProjectCommand } from './commands';
import { createTextUndo, documentTextOf } from './documentText';
import { createProject, openProject, type ProjectContext } from './project';

function context(fs: MemoryFileSystem, deviceId: string, clock = createManualClock(1000)) {
  const ctx: ProjectContext = { fs, deviceId, clock, ids: createSequentialIdGenerator(deviceId) };
  return ctx;
}

async function projectWithDocument(ctx: ProjectContext) {
  const created = await createProject(ctx, 'Игра');
  if (!created.ok) throw new Error(created.error);
  const project = created.value;
  const result = executeProjectCommand(
    project.projectDoc.doc,
    { kind: 'createDocument', folderId: null, title: 'Сюжет' },
    ctx,
  );
  const documentId = (result.ok ? result.value.createdId : '') as DocumentId; // создан выше
  return { project, documentId };
}

describe('текст документа', () => {
  it('лежит в своём файле папки устройства и сливается с другим устройством', async () => {
    const pcFs = createMemoryFileSystem();
    const { project, documentId } = await projectWithDocument(context(pcFs, 'pc'));
    documentTextOf((await project.openText(documentId)).doc).insert(0, 'Пролог');
    await project.close();
    expect(pcFs.snapshot().has(`data/pc/${documentId}.log`)).toBe(true);

    const phoneFs = createMemoryFileSystem();
    for (const [path, data] of pcFs.snapshot()) phoneFs.putExternal(path, data);
    const phone = await openProject(context(phoneFs, 'phone'));
    if (!phone.ok) throw new Error(phone.error);
    const phoneText = documentTextOf((await phone.value.openText(documentId)).doc);
    phoneText.insert(phoneText.length, '. Трюм.');
    await phone.value.close();
    expect(phoneText.toJSON()).toBe('Пролог. Трюм.');
    expect([...phoneFs.snapshot().keys()].some((path) => path.startsWith('data/phone/'))).toBe(
      true,
    );
  });

  it('через 30 дней в корзине файлы текста своего устройства удаляются', async () => {
    const fs = createMemoryFileSystem();
    const clock = createManualClock(1000);
    const ctx = context(fs, 'pc', clock);
    const { project, documentId } = await projectWithDocument(ctx);
    documentTextOf((await project.openText(documentId)).doc).insert(0, 'Черновик');
    executeProjectCommand(project.projectDoc.doc, { kind: 'deleteDocument', documentId }, ctx);
    await project.close();
    expect(fs.snapshot().has(`data/pc/${documentId}.log`)).toBe(true);
    clock.advance(TRASH_RETENTION_MS);
    const reopened = await openProject(ctx);
    if (!reopened.ok) throw new Error(reopened.error);
    expect(fs.snapshot().has(`data/pc/${documentId}.log`)).toBe(false);
    await reopened.value.close();
  });

  it('недопустимый id документа не превращается в путь к файлу', async () => {
    const fs = createMemoryFileSystem();
    const { project } = await projectWithDocument(context(fs, 'pc'));
    const bad = '../../x' as DocumentId; // проверяем защиту от подмены id
    await expect(project.openText(bad)).rejects.toThrow('Недопустимый id документа');
  });

  it('отмена текста не трогает правки другого устройства', () => {
    const doc = new Y.Doc();
    const text = documentTextOf(doc);
    const undo = createTextUndo(doc);
    const remote = new Y.Doc();
    documentTextOf(remote).insert(0, 'чужое ');
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(remote));
    doc.transact(() => {
      text.insert(text.length, 'своё');
    }, LOCAL_ORIGIN);
    undo.undo();
    expect(text.toJSON()).toBe('чужое ');
    undo.destroy();
  });

  it('команда рядом с набором текста — отдельный шаг отмены', () => {
    const doc = new Y.Doc();
    const text = documentTextOf(doc);
    const undo = createTextUndo(doc);
    const write = (value: string) => {
      doc.transact(() => {
        text.insert(text.length, value);
      }, LOCAL_ORIGIN);
    };
    write('один');
    write(' два');
    undo.undo();
    expect(text.toJSON()).toBe('один');
    undo.redo();
    expect(text.toJSON()).toBe('один два');
    undo.destroy();
  });
});
