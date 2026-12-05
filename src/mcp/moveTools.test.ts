import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readElements, type OpenProject } from '../data';
import { startHarness, type Harness } from './testHarness';

describe('сервер MCP: перестановка элементов', () => {
  let harness: Harness;
  let app: OpenProject;
  const target = { project: 'Ферма', board: 'Ферма' };
  const appElement = async (key: string) => {
    await app.refreshAll();
    const board = await app.openBoard(app.meta.rootBoardId);
    return readElements(board.doc).items.find((element) => element.key === key);
  };

  beforeEach(async () => {
    harness = await startHarness();
    app = await harness.createAppProject('Ферма');
    await app.flushAll();
    await harness.call('sync_sections', {
      ...target,
      sections: [
        { key: 'stage-1', title: '1' },
        { key: 'stage-2', title: '2', near: 'stage-1' },
      ],
      frames: [{ key: 'theme', title: 'Тема', contains: ['stage-1', 'stage-2'] }],
    });
  });
  afterEach(async () => {
    await harness.dispose();
  });

  it('переставляет секции и меняет размер рамки одним действием', async () => {
    const result = await harness.call('move_elements', {
      ...target,
      moves: [
        { ref: 'stage-1', x: 500, y: 100 },
        { ref: 'stage-2', x: 800, y: 100 },
        { ref: 'theme', x: 476, y: 20, width: 600, height: 200 },
      ],
    });
    expect(result).toEqual({ text: 'Переставлено: 3', error: false });
    expect(await appElement('stage-2')).toMatchObject({ x: 800, y: 100 });
    expect(await appElement('theme')).toMatchObject({ x: 476, y: 20, width: 600, height: 200 });
  });

  it('неизвестный элемент — ошибка, ничего не сдвинуто', async () => {
    const before = await appElement('stage-1');
    const result = await harness.call('move_elements', {
      ...target,
      moves: [
        { ref: 'stage-1', x: 999, y: 999 },
        { ref: 'нет', x: 0, y: 0 },
      ],
    });
    expect(result).toEqual({ text: 'Элемент «нет» не найден на доске', error: true });
    expect(await appElement('stage-1')).toMatchObject({ x: before?.x, y: before?.y });
  });
});
