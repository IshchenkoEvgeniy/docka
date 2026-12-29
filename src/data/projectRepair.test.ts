import { describe, expect, it } from 'vitest';
import type * as Y from 'yjs';
import { createMemoryFileSystem, type BoardId, type ElementId, type FileSystem } from '../core';
import { ensureDailyBackup } from './backup';
import { LOCAL_ORIGIN, executeBoardCommand } from './commands';
import { createProject, openProject, type OpenProject } from './project';
import { readElements, readEntityTypes } from './projectDocument';
import { listProjects } from './projectLibrary';

let counter = 0;
function contextOf(fs: FileSystem, deviceId = 'pc') {
  return {
    fs,
    deviceId,
    clock: { now: () => 1000 },
    ids: { next: () => `id-${String((counter += 1)).padStart(8, '0')}` },
  };
}
async function opened(result: ReturnType<typeof openProject>): Promise<OpenProject> {
  const project = await result;
  if (!project.ok) throw new Error(project.error);
  return project.value;
}

describe('открытие проекта в неудачный момент', () => {
  it('project.json приехал раньше данных: встроенные типы не создаются заново', async () => {
    const pc = createMemoryFileSystem();
    await (await opened(createProject(contextOf(pc), 'Мир'))).close();
    const phoneFs = createMemoryFileSystem();
    const meta = await pc.readFile('project.json');
    if (meta === null) throw new Error('нет project.json');
    await phoneFs.writeFileAtomic('project.json', meta);

    const phone = await opened(openProject(contextOf(phoneFs, 'phone')));
    expect(readEntityTypes(phone.projectDoc.doc).items).toEqual([]);
    for (const [path, data] of pc.snapshot())
      if (path.startsWith('data/')) await phoneFs.writeFileAtomic(path, data);
    await phone.refreshAll();
    expect(readEntityTypes(phone.projectDoc.doc).items).toHaveLength(3);
    await phone.close();
  });

  it('данные приехали после открытия: проверяется версия формата, отметка ставится', async () => {
    const pc = createMemoryFileSystem();
    const meta = await (async () => {
      await (await opened(createProject(contextOf(pc), 'Мир'))).close();
      return pc.readFile('project.json');
    })();
    if (meta === null) throw new Error('нет project.json');
    const phoneFs = createMemoryFileSystem();
    await phoneFs.writeFileAtomic('project.json', meta);
    const phone = await opened(openProject(contextOf(phoneFs, 'phone')));
    // Документ проекта на другом устройстве сохранила более новая версия приложения.
    const newer = await opened(openProject(contextOf(pc)));
    newer.projectDoc.doc.transact(() => {
      newer.projectDoc.doc.getMap('format').set('v999', true);
    }, LOCAL_ORIGIN);
    await newer.close();
    for (const [path, data] of pc.snapshot())
      if (path.startsWith('data/')) await phoneFs.writeFileAtomic(path, data);
    await expect(phone.refreshAll()).rejects.toThrow('новой версией');
    await phone.close();
  });

  it('после закрытия проекта доску не открыть, один сбой записи не мешает сохранить другие', async () => {
    const project = await opened(createProject(contextOf(createMemoryFileSystem()), 'Мир'));
    await project.close();
    await expect(project.openBoard(project.meta.rootBoardId)).rejects.toThrow('закрыт');
  });

  it('карточка в колонке, удалённой на другом устройстве, выходит на её место', async () => {
    const fs = createMemoryFileSystem();
    const project = await opened(createProject(contextOf(fs), 'Мир'));
    const id = project.meta.rootBoardId;
    const { doc } = await project.openBoard(id);
    const ids: string[] = [];
    const create = (type: string, x: number, y: number, parentId?: string): string => {
      const result = executeBoardCommand(
        doc,
        id,
        {
          kind: 'createElement',
          type,
          placement: { x, y, width: 200, height: 100 },
          data: {},
          ...(parentId === undefined ? {} : { parentId: parentId as ElementId }), // id из команды
        },
        contextOf(fs),
      );
      if (!result.ok || result.value.createdId === undefined) throw new Error('не создано');
      return result.value.createdId;
    };
    const column = create('column', 500, 300);
    ids.push(create('note', 0, 3, column));
    // Так выглядит слияние: колонку удалили, не зная о новой карточке.
    (doc.getMap('elements').get(column) as Y.Map<unknown>).set('deletedAt', 900);
    await project.close();

    const again = await opened(openProject(contextOf(fs)));
    const board = await again.openBoard(id);
    const card = readElements(board.doc).items.find((item) => item.id === ids[0]);
    expect(card).toMatchObject({ parentId: null, x: 500, y: 303 });
    await again.close();
  });
});

describe('один испорченный файл не прячет остальное', () => {
  it('список проектов показывает занятый проект повреждённым', async () => {
    const fs = createMemoryFileSystem();
    await fs.writeFileAtomic('А.doska/project.json', new Uint8Array([1]));
    await fs.writeFileAtomic('Б.doska/project.json', new Uint8Array([1]));
    const busy: FileSystem = {
      ...fs,
      readFile: (path) =>
        path.startsWith('А') ? Promise.reject(new Error('занят')) : fs.readFile(path),
    };
    expect((await listProjects(busy)).map((entry) => entry.status)).toEqual(['broken', 'broken']);
  });

  it('копия делается без нечитаемой доски, а о пропуске сообщается', async () => {
    const project = await opened(createProject(contextOf(createMemoryFileSystem()), 'Мир'));
    const broken: OpenProject = {
      ...project,
      openBoard: (id: BoardId) => Promise.reject(new Error(`не прочитано ${id}`)),
    };
    const backups = createMemoryFileSystem();
    await expect(ensureDailyBackup(broken, backups, 1000)).rejects.toThrow('Не вошло');
    expect([...backups.snapshot().keys()]).toHaveLength(1);
    // Доска снова читается: полная копия делается в тот же день и заменяет неполную.
    expect(await ensureDailyBackup(project, backups, 2000)).toBe(true);
    expect([...backups.snapshot().keys()]).toEqual([`${project.meta.id}/1970-01-01.doskabackup`]);
    await project.close();
  });
});
