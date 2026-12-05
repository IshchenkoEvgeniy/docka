import { describe, expect, it } from 'vitest';
import { ElementSchema, type BoardElement } from '../../core';
import type { BoardDirectory } from '../../elements';
import { nestedBoardIds } from './pdfBoards';
import { createExportPlan } from './plan';

function element(id: string, type: string, x: number, y: number, data: object): BoardElement {
  return ElementSchema.parse({
    id,
    boardId: 'board-0001',
    type,
    x,
    y,
    width: 200,
    height: 100,
    z: 0,
    parentId: null,
    color: 'default',
    locked: false,
    tags: {},
    data,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  });
}

const boardCard = (id: string, boardId: string, x: number, y: number) =>
  element(id, 'board', x, y, { boardId });

function directory(deleted: string[] = []): BoardDirectory {
  return {
    subscribe: () => () => undefined,
    get: (id) =>
      id === 'missing-1'
        ? null
        : { title: id, deleted: deleted.includes(id), status: null, foundation: false },
  };
}

function plan(elements: BoardElement[]) {
  const result = createExportPlan(
    {
      elements: new Map(elements.map((item) => [item.id, item])),
      connections: new Map(),
      selection: new Set(),
      connectionSelection: new Set(),
    },
    'board',
  );
  if (result === null) throw new Error('Пустой план');
  return result;
}

describe('вложенные доски в PDF', () => {
  it('порядок чтения: сверху вниз, затем слева направо; заметки не учитываются', () => {
    const exported = plan([
      boardCard('card-0003', 'board-ccc', 0, 400),
      boardCard('card-0002', 'board-bbb', 500, 0),
      boardCard('card-0001', 'board-aaa', 0, 0),
      element('note-0001', 'note', 0, 200, {}),
    ]);
    expect(nestedBoardIds(exported, directory(), new Set())).toEqual([
      'board-aaa',
      'board-bbb',
      'board-ccc',
    ]);
  });

  it('без повторов, циклов, удалённых и отсутствующих досок', () => {
    const exported = plan([
      boardCard('card-0001', 'board-aaa', 0, 0),
      boardCard('card-0002', 'board-aaa', 300, 0),
      boardCard('card-0003', 'board-0001', 0, 200),
      boardCard('card-0004', 'board-del', 0, 400),
      boardCard('card-0005', 'missing-1', 0, 600),
      boardCard('card-0006', 'board-bbb', 0, 800),
    ]);
    expect(nestedBoardIds(exported, directory(['board-del']), new Set(['board-0001']))).toEqual([
      'board-aaa',
      'board-bbb',
    ]);
    expect(nestedBoardIds(exported, null, new Set())).toEqual([]);
  });
});
