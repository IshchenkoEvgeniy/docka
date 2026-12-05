import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createManualClock,
  createMemoryFileSystem,
  createSequentialIdGenerator,
  type BoardElement,
} from '../../../core';
import {
  createProject,
  executeBoardCommand,
  fragmentToRich,
  readConnections,
  readElements,
  textOf,
  type OpenProject,
} from '../../../data';
import { readBoardSnapshot } from '../boardSnapshot';
import { applySync } from './applySync';
import type { SyncInput } from './syncInput';
import { readSyncMarker, writeSyncMarker } from './syncMarker';
import { planSync } from './syncPlan';

const environment = { clock: createManualClock(1000), ids: createSequentialIdGenerator('el') };
const newId = () => environment.ids.next();

const farm: SyncInput = {
  sections: [
    {
      key: 'stage-1',
      title: '1. Каркас',
      status: 'done',
      foundation: true,
      tasks: [{ key: 't1', text: 'Проект Godot', done: true }],
    },
    {
      key: 'stage-2',
      title: '2. Грядки',
      status: 'inProgress',
      near: 'stage-1',
      notes: 'Результат: грядки растут.',
      tasks: [
        { key: 't2a', text: 'Посадка', done: true },
        { text: 'Полив', done: false },
      ],
      scheme: [{ text: 'Почва', children: [{ text: 'Влажность' }] }],
    },
  ],
  links: [{ from: 'stage-1', to: 'stage-2' }],
  frames: [{ key: 'theme-base', title: 'Основа', contains: ['stage-1', 'stage-2'] }],
};

describe('синхронизация карты по ключам (ADR 0019)', () => {
  let project: OpenProject;
  const boardId = () => project.meta.rootBoardId;
  const elements = async () =>
    readElements((await project.openBoard(boardId())).doc).items.filter(
      (element) => element.deletedAt === null,
    );
  const byKey = async (key: string): Promise<BoardElement> => {
    const found = (await elements()).find((element) => element.key === key);
    if (found === undefined) throw new Error(`нет ${key}`);
    return found;
  };
  const sync = async (input: SyncInput) => {
    const snapshot = await readBoardSnapshot(project, boardId());
    const plan = planSync(snapshot, input, newId);
    const applied = applySync(snapshot, plan, environment);
    if (!applied.ok) throw new Error(applied.error);
    return { plan, counts: applied.value };
  };
  const taskOf = async (key: string, text: string) => {
    const data = (await byKey(key)).data as { tasks?: Record<string, { text: string }> };
    return Object.values(data.tasks ?? {}).find((task) => task.text === text);
  };

  beforeEach(async () => {
    const created = await createProject(
      { fs: createMemoryFileSystem(), ...environment, deviceId: 'mcp-test-pc' },
      'Ферма',
    );
    if (!created.ok) throw new Error(created.error);
    project = created.value;
  });
  afterEach(async () => {
    await project.close();
  });

  it('пустая доска: секции, рамка и связь создаются; новая секция — над соседом', async () => {
    const { counts } = await sync(farm);
    expect(counts.createdKeys).toEqual(['stage-1', 'stage-2']);
    expect(counts.tasksAdded).toBe(3);
    const [stage1, stage2, frame] = [
      await byKey('stage-1'),
      await byKey('stage-2'),
      await byKey('theme-base'),
    ];
    expect(stage2.y).toBeLessThan(stage1.y);
    expect(stage2.x).toBe(stage1.x);
    expect(frame.type).toBe('frame');
    expect(frame.y).toBeLessThan(stage2.y);
    expect(frame.y + frame.height).toBeGreaterThan(stage1.y + stage1.height);
    expect(stage2.data).toMatchObject({ title: '2. Грядки', status: 'inProgress' });
    const board = await project.openBoard(boardId());
    const notes = textOf(board.doc, stage2.id);
    expect(JSON.stringify(notes === null ? null : fragmentToRich(notes))).toContain(
      'грядки растут',
    );
    const [connection] = readConnections(board.doc).items;
    expect(connection?.from).toMatchObject({ elementId: stage1.id });
    expect(connection?.to).toMatchObject({ elementId: stage2.id });
  });

  it('повтор той же синхронизации ничего не меняет', async () => {
    await sync(farm);
    const before = JSON.stringify(await elements());
    const { plan } = await sync(farm);
    expect(plan.created).toHaveLength(0);
    expect(plan.updates).toHaveLength(0);
    expect(plan.links).toHaveLength(0);
    expect(plan.frames).toHaveLength(0);
    expect(plan.unchanged).toEqual(['stage-1', 'stage-2']);
    expect(JSON.stringify(await elements())).toBe(before);
  });

  it('ручные правки целы: положение, название, снятая отметка, удалённая задача', async () => {
    await sync(farm);
    const board = await project.openBoard(boardId());
    const stage2 = await byKey('stage-2');
    const tasks = (stage2.data as { tasks: Record<string, { text: string }> }).tasks;
    const id = (text: string) => Object.entries(tasks).find(([, task]) => task.text === text)?.[0];
    const plant = id('Посадка');
    const water = id('Полив');
    if (plant === undefined || water === undefined) throw new Error('нет задач');
    executeBoardCommand(
      board.doc,
      boardId(),
      {
        kind: 'updateElement',
        elementId: stage2.id,
        changes: {
          data: {
            title: 'Грядки (моё)',
            tasks: { [plant]: { done: false }, [water]: { removed: true } },
          },
        },
      },
      environment,
    );
    executeBoardCommand(
      board.doc,
      boardId(),
      {
        kind: 'moveElements',
        moves: [{ elementId: stage2.id, x: stage2.x + 500, y: stage2.y }],
      },
      environment,
    );
    const changed: SyncInput = {
      sections: [
        {
          key: 'stage-2',
          title: '2. Грядки',
          tasks: [
            { key: 't2a', text: 'Посадка', done: false },
            { text: 'Полив', done: true },
            { key: 't2c', text: 'Урожай', done: true },
          ],
        },
      ],
    };
    const { counts } = await sync(changed);
    expect(counts).toMatchObject({ tasksAdded: 1, ticked: 0, updatedKeys: ['stage-2'] });
    const after = await byKey('stage-2');
    expect(after.x).toBe(stage2.x + 500);
    expect(after.data).toMatchObject({ title: 'Грядки (моё)' });
    expect(await taskOf('stage-2', 'Посадка')).toMatchObject({ done: false });
    expect(await taskOf('stage-2', 'Полив')).toMatchObject({ removed: true, done: false });
    expect(await taskOf('stage-2', 'Урожай')).toMatchObject({ done: true, key: 't2c' });
  });

  it('отметка из входа ставится, а совпадение по тексту дописывает ключ', async () => {
    await sync(farm);
    const { counts } = await sync({
      sections: [
        { key: 'stage-2', title: 'x', tasks: [{ key: 'water', text: 'Полив', done: true }] },
      ],
    });
    expect(counts.ticked).toBe(1);
    expect(await taskOf('stage-2', 'Полив')).toMatchObject({ done: true, key: 'water' });
  });

  it('пробный прогон — план без записи; неизвестный сосед — предупреждение', async () => {
    const snapshot = await readBoardSnapshot(project, boardId());
    const plan = planSync(
      snapshot,
      {
        sections: [{ key: 'lost', title: 'Потерянная', near: 'nobody' }],
        links: [{ from: 'lost', to: 'x' }],
      },
      newId,
    );
    expect(plan.created).toHaveLength(1);
    expect(plan.warnings).toContain('Сосед «nobody» для «lost» не найден');
    expect(plan.warnings).toContain('Связь lost → x: нет такой секции');
    expect(await elements()).toHaveLength(0);
  });

  it('новая секция в существующей рамке растягивает рамку', async () => {
    await sync(farm);
    const frame = await byKey('theme-base');
    await sync({
      sections: [{ key: 'stage-3', title: '3. Полив', near: 'stage-2' }],
      frames: [{ key: 'theme-base', title: 'Основа', contains: ['stage-3'] }],
    });
    const grown = await byKey('theme-base');
    expect(grown.y).toBeLessThan(frame.y);
    expect(grown.y + grown.height).toBe(frame.y + frame.height);
  });

  it('отметка синхронизации: своя папка устройства, битый файл не мешает', async () => {
    expect(await readSyncMarker(project.fs, 'mcp-test-pc', 'b1')).toBeNull();
    await writeSyncMarker(project.fs, 'mcp-test-pc', 'b1', { marker: 'abc123', at: 5 });
    await writeSyncMarker(project.fs, 'mcp-test-pc', 'b2', { marker: 'def', at: 6 });
    expect(await readSyncMarker(project.fs, 'mcp-test-pc', 'b1')).toEqual({
      marker: 'abc123',
      at: 5,
    });
    await project.fs.writeFileAtomic(
      'data/mcp-test-pc/mcp-sync.json',
      new TextEncoder().encode('{'),
    );
    expect(await readSyncMarker(project.fs, 'mcp-test-pc', 'b1')).toBeNull();
  });
});
