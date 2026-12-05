import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createManualClock,
  createMemoryFileSystem,
  createSequentialIdGenerator,
  type ElementId,
  type NewElement,
} from '../../core';
import { createProject, executeBoardCommand, readElements, type OpenProject } from '../../data';
import { assignKeys } from './assignKeys';
import { readBoardSnapshot } from './boardSnapshot';
import { elementDetails } from './elementDetails';
import { boardOutline } from './outline';

const environment = { clock: createManualClock(1000), ids: createSequentialIdGenerator('el') };

const section = (y: number, data: Record<string, unknown>, key?: string): NewElement => ({
  type: 'section',
  placement: { x: 0, y, width: 240, height: 56 },
  data,
  ...(key === undefined ? {} : { key }),
});

describe('ИИ читает доску: обзор, подробности, ключи', () => {
  let project: OpenProject;
  let ids: ElementId[] = [];

  beforeEach(async () => {
    const created = await createProject(
      {
        fs: createMemoryFileSystem(),
        clock: environment.clock,
        ids: environment.ids,
        deviceId: 'pc',
      },
      'Ферма',
    );
    if (!created.ok) throw new Error(created.error);
    project = created.value;
    const board = await project.openBoard(project.meta.rootBoardId);
    const elements: NewElement[] = [
      section(
        200,
        {
          title: '2. Грядки',
          status: 'inProgress',
          tasks: {
            a: { text: 'Посадка', done: true, order: 1, key: 't-plant' },
            b: { text: 'Полив', done: false, order: 2 },
          },
        },
        'stage-2',
      ),
      section(0, { title: '1. Каркас', status: 'done', foundation: true }),
      { type: 'note', placement: { x: 400, y: 0, width: 200, height: 80 }, data: {}, richText: [] },
    ];
    const result = executeBoardCommand(
      board.doc,
      project.meta.rootBoardId,
      { kind: 'createElements', elements },
      environment,
    );
    if (!result.ok) throw new Error(result.error);
    ids = (result.value.createdIds ?? []) as ElementId[]; // createElements отдаёт id созданных
    const [stage2, stage1] = ids;
    if (stage1 === undefined || stage2 === undefined) throw new Error('нет секций');
    executeBoardCommand(
      board.doc,
      project.meta.rootBoardId,
      {
        kind: 'createConnection',
        from: { kind: 'element', elementId: stage1, side: 'auto' },
        to: { kind: 'element', elementId: stage2, side: 'auto' },
      },
      environment,
    );
  });
  afterEach(async () => {
    await project.close();
  });

  it('обзор: сначала с ключом, затем без; сводка секции машинными кодами', async () => {
    const outline = boardOutline(await readBoardSnapshot(project, project.meta.rootBoardId));
    const lines = outline.split('\n');
    expect(lines[0]).toContain('элементов 3, связей 1');
    expect(lines[1]).toBe('С ключом:');
    expect(lines[2]).toBe('stage-2 · section · 2. Грядки · status=inProgress tasks=1/2');
    expect(lines[3]).toBe('Без ключа:');
    expect(lines[4]).toBe(
      `${String(ids[1])} · section · 1. Каркас · status=done tasks=0/0 foundation`,
    );
    expect(lines[5]).toContain('· note');
  });

  it('обзор только секций', async () => {
    const snapshot = await readBoardSnapshot(project, project.meta.rootBoardId);
    expect(boardOutline(snapshot, { types: ['section'] })).not.toContain('· note');
  });

  it('подробности по ключу и id: задачи с отметками и связи', async () => {
    const snapshot = await readBoardSnapshot(project, project.meta.rootBoardId);
    const details = elementDetails(snapshot, ['stage-2', String(ids[1]), 'нет-такого']);
    expect(details).toContain('## stage-2 · section · status=inProgress tasks=1/2');
    expect(details).toContain('- [x] Посадка');
    expect(details).toContain('- [ ] Полив');
    expect(details).toContain(`Зависит от: ${String(ids[1])} (1. Каркас)`);
    expect(details).toContain('Открывает: stage-2 (2. Грядки)');
    expect(details).toContain('## нет-такого\nНе найден на доске');
  });

  it('ключи: присваиваются одной транзакцией; занятый или повторный ключ — ничего не меняется', async () => {
    const snapshot = await readBoardSnapshot(project, project.meta.rootBoardId);
    const stage1 = String(ids[1]);
    const note = String(ids[2]);
    expect(assignKeys(snapshot, [{ elementId: stage1, key: 'stage-2' }], environment)).toEqual({
      ok: false,
      error: `Ключ «stage-2» уже у элемента ${String(ids[0])}`,
    });
    const twice = assignKeys(
      snapshot,
      [
        { elementId: stage1, key: 'x' },
        { elementId: note, key: 'x' },
      ],
      environment,
    );
    expect(twice.ok).toBe(false);
    expect(assignKeys(snapshot, [{ elementId: stage1, key: 'плохой ключ' }], environment).ok).toBe(
      false,
    );
    expect(assignKeys(snapshot, [{ elementId: stage1, key: 'stage-1' }], environment)).toEqual({
      ok: true,
      value: 1,
    });
    const board = await project.openBoard(project.meta.rootBoardId);
    const keys = readElements(board.doc).items.map((element) => element.key);
    expect(keys.sort()).toEqual(['stage-1', 'stage-2', undefined]);
  });

  it('повторяющийся ключ из файла: предупреждение в обзоре, берётся первый', async () => {
    const board = await project.openBoard(project.meta.rootBoardId);
    executeBoardCommand(
      board.doc,
      project.meta.rootBoardId,
      { kind: 'createElement', ...section(400, { title: 'Двойник' }, 'stage-2') },
      environment,
    );
    const snapshot = await readBoardSnapshot(project, project.meta.rootBoardId);
    expect(boardOutline(snapshot)).toContain('Повторяются ключи (берётся первый элемент): stage-2');
    expect(snapshot.byKey.get('stage-2')?.id).toBe(ids[0]);
  });
});
