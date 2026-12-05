import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readBoards, readElements, type OpenProject } from '../data';
import { OTHER_LIVE_PID, startHarness, type Harness } from './testHarness';

const map = {
  project: 'Ферма',
  board: 'Ферма',
  sections: [
    { key: 'stage-1', title: '1. Каркас', status: 'done', tasks: [{ text: 'Godot', done: true }] },
    {
      key: 'stage-2',
      title: '2. Грядки',
      near: 'stage-1',
      tasks: [
        { key: 'plant', text: 'Посадка', done: false },
        { key: 'water', text: 'Полив', done: false },
      ],
    },
  ],
  links: [{ from: 'stage-1', to: 'stage-2' }],
};

describe('сервер MCP: синхронизация и правки', () => {
  let harness: Harness;
  let app: OpenProject;
  const appSections = async () => {
    await app.refreshAll();
    const board = await app.openBoard(app.meta.rootBoardId);
    return readElements(board.doc).items.filter((element) => element.type === 'section');
  };

  beforeEach(async () => {
    harness = await startHarness();
    app = await harness.createAppProject('Ферма');
    await app.flushAll();
  });
  afterEach(async () => {
    await harness.dispose();
  });

  it('пробный прогон ничего не пишет; синхронизация видна «приложению»; отметка — в обзоре', async () => {
    const dry = await harness.call('sync_sections', { ...map, dryRun: true });
    expect(dry.text).toContain('Пробный прогон');
    expect(dry.text).toContain('Создано секций: 2 (stage-1, stage-2)');
    expect(await appSections()).toHaveLength(0);
    const done = await harness.call('sync_sections', { ...map, marker: 'abc123' });
    expect(done.error).toBe(false);
    expect(done.text).toContain('Новых связей: 1');
    expect((await appSections()).map((element) => element.key).sort()).toEqual([
      'stage-1',
      'stage-2',
    ]);
    const outline = await harness.call('board_outline', { project: 'Ферма', board: 'Ферма' });
    expect(outline.text).toContain('abc123');
    const again = await harness.call('sync_sections', map);
    expect(again.text).toContain('Без изменений: 2');
  });

  it('update_section: отметить, снять, дописать заметку; неизвестная задача — ошибка без правок', async () => {
    await harness.call('sync_sections', map);
    const bad = await harness.call('update_section', {
      project: 'Ферма',
      board: 'Ферма',
      section: 'stage-2',
      tick: ['plant', 'нет такой'],
    });
    expect(bad).toEqual({ text: 'Задача «нет такой» не найдена в секции', error: true });
    const good = await harness.call('update_section', {
      project: 'Ферма',
      board: 'Ферма',
      section: 'stage-2',
      tick: ['plant', 'Полив'],
      status: 'inProgress',
      notes: 'Полив готов.',
    });
    expect(good.text).toBe('Секция stage-2: status изменено, отмечено задач: 2, заметка дописана');
    const stage2 = (await appSections()).find((element) => element.key === 'stage-2');
    expect(stage2?.data).toMatchObject({ status: 'inProgress' });
    const tasks = Object.values(
      (stage2?.data as { tasks: Record<string, { done: boolean }> }).tasks,
    );
    expect(tasks.every((task) => task.done)).toBe(true);
  });

  it('create_board и add_elements', async () => {
    const created = await harness.call('create_board', { project: 'Ферма', title: 'Карта' });
    expect(created.text).toMatch(/^Доска «Карта» создана: /);
    await app.refreshAll();
    expect(readBoards(app.projectDoc.doc).items.map((board) => board.title)).toContain('Карта');
    const added = await harness.call('add_elements', {
      project: 'Ферма',
      board: 'Карта',
      elements: [
        { type: 'title', text: 'Карта развития', key: 'head' },
        { type: 'note', text: 'Заметка' },
      ],
    });
    expect(added.text).toMatch(/^Добавлено: head, /);
    const wrong = await harness.call('add_elements', {
      project: 'Ферма',
      board: 'Карта',
      elements: [{ type: 'image', text: 'x' }],
    });
    expect(wrong).toEqual({ text: 'Тип «image» не принимает текст', error: true });
  });

  it('замок: при живом втором сервере запись запрещена, чтение работает', async () => {
    await harness.workspace.close();
    const lock = JSON.stringify({ pid: OTHER_LIVE_PID, at: 1 });
    await app.fs.writeFileAtomic('data/mcp-test-host/.lock', new TextEncoder().encode(lock));
    const read = await harness.call('board_outline', { project: 'Ферма', board: 'Ферма' });
    expect(read.error).toBe(false);
    const write = await harness.call('sync_sections', map);
    expect(write.error).toBe(true);
    expect(write.text).toContain('уже правит другой сервер Доски');
  });
});
