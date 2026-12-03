import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  ElementIdSchema,
  createManualClock,
  createSequentialIdGenerator,
  type BoardId,
} from '../../core';
import { readElements } from '../projectDocument';
import { executeBoardCommand } from './boardCommands';

const boardId = 'board-000001' as BoardId; // id в тесте заведомо корректный

function setup() {
  const doc = new Y.Doc();
  const environment = { clock: createManualClock(5), ids: createSequentialIdGenerator('el') };
  const create = (data: Record<string, unknown>) => {
    const result = executeBoardCommand(
      doc,
      boardId,
      {
        kind: 'createElement',
        type: 'drawing',
        placement: { x: 0, y: 0, width: 100, height: 100 },
        data,
      },
      environment,
    );
    return ElementIdSchema.parse(result.ok ? result.value.createdId : '');
  };
  return { doc, environment, create };
}

describe('editElements', () => {
  it('сливает data по полям, меняет рамку и отправляет в корзину одним шагом', () => {
    const { doc, environment, create } = setup();
    const kept = create({ strokes: { a: { erased: { x: [0, 1] } } } });
    const removed = create({ strokes: {} });
    const result = executeBoardCommand(
      doc,
      boardId,
      {
        kind: 'editElements',
        edits: [
          {
            elementId: kept,
            data: { strokes: { a: { erased: { y: [3, 4] } }, b: { points: [1, 2] } } },
            placement: { x: 10, y: 20, width: 200, height: 150 },
          },
        ],
        deleteIds: [removed],
      },
      environment,
    );
    expect(result.ok).toBe(true);
    const elements = new Map(readElements(doc).items.map((element) => [element.id, element]));
    expect(elements.get(kept)).toMatchObject({
      x: 10,
      y: 20,
      width: 200,
      height: 150,
      data: { strokes: { a: { erased: { x: [0, 1], y: [3, 4] } }, b: { points: [1, 2] } } },
    });
    expect(elements.get(removed)?.deletedAt).not.toBeNull();
  });

  it('несуществующий элемент — ничего не меняется', () => {
    const { doc, environment, create } = setup();
    const kept = create({});
    const result = executeBoardCommand(
      doc,
      boardId,
      {
        kind: 'editElements',
        edits: [
          { elementId: kept, placement: { x: 5, y: 5, width: 50, height: 50 } },
          { elementId: ElementIdSchema.parse('missing01'), data: {} },
        ],
      },
      environment,
    );
    expect(result.ok).toBe(false);
    expect(readElements(doc).items[0]).toMatchObject({ x: 0, width: 100 });
  });
});
