import { describe, expect, it } from 'vitest';
import {
  BUILTIN_TYPE_IDS,
  createManualClock,
  createMemoryFileSystem,
  createSequentialIdGenerator,
  plainToRichText,
  type BoardId,
} from '../../core';
import { createProject, executeBoardCommand, executeProjectCommand } from '../../data';
import { collectBoard } from './collectBoard';

describe('собрать доску в документ', () => {
  it('текст карточек, ссылка на сущность и картинка из файлов проекта', async () => {
    const fs = createMemoryFileSystem();
    const ctx = {
      fs,
      deviceId: 'pc',
      clock: createManualClock(1),
      ids: createSequentialIdGenerator('pc'),
    };
    const created = await createProject(ctx, 'Игра');
    if (!created.ok) throw new Error(created.error);
    const project = created.value;
    const boardId: BoardId = project.meta.rootBoardId;
    const entity = executeProjectCommand(
      project.projectDoc.doc,
      { kind: 'createEntity', typeId: BUILTIN_TYPE_IDS.npc, name: 'Гаррет' },
      ctx,
    );
    const board = await project.openBoard(boardId);
    const asset = `${'c'.repeat(64)}.png`;
    executeBoardCommand(
      board.doc,
      boardId,
      {
        kind: 'createElements',
        elements: [
          {
            type: 'note',
            placement: { x: 0, y: 0, width: 200, height: 40 },
            data: {},
            richText: plainToRichText('Трюм корабля'),
          },
          {
            type: 'image',
            placement: { x: 0, y: 100, width: 200, height: 200 },
            data: { asset, naturalWidth: 10, naturalHeight: 10 },
          },
          {
            type: 'entity',
            placement: { x: 0, y: 400, width: 200, height: 60 },
            data: { entityId: entity.ok ? entity.value.createdId : '', view: 'chip' },
          },
        ],
      },
      ctx,
    );
    const { title, markdown } = await collectBoard(project, boardId);
    expect(title).toBe('Игра');
    expect(markdown).toContain('Трюм корабля');
    expect(markdown).toContain(`assets/${asset}`);
    expect(markdown).toContain('[[Гаррет]]');
  });
});
