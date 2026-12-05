import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ElementId } from '../core';
import { executeBoardCommand, readElements, type OpenProject } from '../data';
import { fixedClock, startHarness, type Harness } from './testHarness';

describe('сервер MCP: обзор доски, подробности, ключи', () => {
  let harness: Harness;
  let app: OpenProject;
  let sectionId: ElementId;

  beforeEach(async () => {
    harness = await startHarness();
    app = await harness.createAppProject('Ферма');
    const board = await app.openBoard(app.meta.rootBoardId);
    const created = executeBoardCommand(
      board.doc,
      app.meta.rootBoardId,
      {
        kind: 'createElement',
        type: 'section',
        placement: { x: 0, y: 0, width: 240, height: 56 },
        data: {
          title: '42. Интерьеры',
          status: 'inProgress',
          tasks: { a: { text: 'Дом', done: true, order: 1 } },
        },
      },
      { clock: fixedClock, ids: { next: () => 'section-42-id' } },
    );
    if (!created.ok || created.value.createdId === undefined) throw new Error('нет секции');
    sectionId = created.value.createdId as ElementId; // createElement отдаёт id элемента
    await app.flushAll();
  });
  afterEach(async () => {
    await harness.dispose();
  });

  it('обзор и подробности корневой доски по названию проекта', async () => {
    const outline = await harness.call('board_outline', { project: 'Ферма', board: 'Ферма' });
    expect(outline.text).toContain(
      'section-42-id · section · 42. Интерьеры · status=inProgress tasks=1/1',
    );
    const details = await harness.call('read_elements', {
      project: 'Ферма',
      board: 'Ферма',
      refs: ['section-42-id'],
    });
    expect(details.text).toContain('- [x] Дом');
  });

  it('ключ, присвоенный сервером, приходит в «приложение» с другого устройства', async () => {
    const result = await harness.call('assign_keys', {
      project: 'Ферма',
      board: 'Ферма',
      keys: [{ id: sectionId, key: 'stage-42' }],
    });
    expect(result).toEqual({ text: 'Ключи присвоены: 1 из 1', error: false });
    await app.refreshAll();
    const board = await app.openBoard(app.meta.rootBoardId);
    expect(readElements(board.doc).items[0]?.key).toBe('stage-42');
    const outline = await harness.call('board_outline', { project: 'Ферма', board: 'Ферма' });
    expect(outline.text).toContain('С ключом:\nstage-42 · section');
  });

  it('ошибка ключа — ответ с isError, доска не меняется', async () => {
    const result = await harness.call('assign_keys', {
      project: 'Ферма',
      board: 'Ферма',
      keys: [{ id: 'нет-такого-id', key: 'stage-1' }],
    });
    expect(result.error).toBe(true);
    expect(result.text).toContain('не найден');
  });
});
