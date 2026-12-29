import { describe, expect, it } from 'vitest';
import {
  createManualClock,
  createMemoryFileSystem,
  createSequentialIdGenerator,
  type FileSystem,
} from '../core';
import { restoreBackup, writeBackup } from './backup';
import { executeProjectCommand } from './commands';
import { documentTextOf } from './documentText';
import { createProject, openProject, type ProjectContext } from './project';
import { readDocuments } from './projectDocument';

function contextOf(fs: FileSystem): ProjectContext {
  return {
    fs,
    deviceId: 'pc',
    clock: createManualClock(1000),
    ids: createSequentialIdGenerator('lease'),
  };
}

async function newProject(fs: FileSystem) {
  const created = await createProject(contextOf(fs), 'Игра');
  if (!created.ok) throw new Error(created.error);
  return created.value;
}

describe('общие документы проекта', () => {
  it('фоновое чтение не закрывает доску, которую тем временем открыл пользователь', async () => {
    const fs = createMemoryFileSystem();
    const project = await newProject(fs);
    const id = project.meta.rootBoardId;
    const background = project.openBoard(id);
    const user = await project.openBoard(id);
    await background;
    await project.closeBoard(id);

    user.doc.getMap('проверка').set('правка', 'сохранена');
    await project.flushAll();

    const reopened = await openProject(contextOf(fs));
    if (!reopened.ok) throw new Error(reopened.error);
    const board = await reopened.value.openBoard(id);
    expect(board.doc.getMap('проверка').get('правка')).toBe('сохранена');
  });

  it('доска, открытая во время закрытия, остаётся той же и сохраняется', async () => {
    const project = await newProject(createMemoryFileSystem());
    const id = project.meta.rootBoardId;
    const first = await project.openBoard(id);
    const closing = project.closeBoard(id);
    const second = await project.openBoard(id);
    await closing;
    expect(second).toBe(first);
    expect(project.openBoardIds()).toEqual([id]);
    await project.closeBoard(id);
    expect(project.openBoardIds()).toEqual([]);
  });

  it('ошибка чтения одной доски не мешает открыть её снова и сохранить остальное', async () => {
    const memory = createMemoryFileSystem();
    let busy = false;
    const fs: FileSystem = {
      ...memory,
      readFile: (path) => (busy ? Promise.reject(new Error('Файл занят')) : memory.readFile(path)),
    };
    const project = await newProject(fs);
    const id = project.meta.rootBoardId;
    busy = true;
    await expect(project.openBoard(id)).rejects.toThrow('Файл занят');
    busy = false;
    await expect(project.flushAll()).resolves.toBeUndefined();
    await expect(project.openBoard(id)).resolves.toBeDefined();
  });

  it('тексты документов попадают в резервную копию и восстанавливаются', async () => {
    const project = await newProject(createMemoryFileSystem());
    const created = executeProjectCommand(
      project.projectDoc.doc,
      { kind: 'createDocument', title: 'Сюжет', folderId: null },
      contextOf(createMemoryFileSystem()),
    );
    if (!created.ok) throw new Error(created.error);
    const [document] = readDocuments(project.projectDoc.doc).items;
    if (document === undefined) throw new Error('нет документа');
    const text = await project.openText(document.id);
    documentTextOf(text.doc).insert(0, 'Пролог');

    const backups = createMemoryFileSystem();
    const { path } = await writeBackup(project, backups, 1000);
    const data = backups.snapshot().get(path);
    if (data === undefined) throw new Error('нет копии');
    const target = createMemoryFileSystem();
    expect((await restoreBackup(data, target, 'pc')).ok).toBe(true);
    const restored = await openProject(contextOf(target));
    if (!restored.ok) throw new Error(restored.error);
    const again = await restored.value.openText(document.id);
    expect(documentTextOf(again.doc).toJSON()).toBe('Пролог');
  });
});
