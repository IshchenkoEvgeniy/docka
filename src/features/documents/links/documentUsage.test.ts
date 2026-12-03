import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  ElementIdSchema,
  createManualClock,
  createSequentialIdGenerator,
  type BoardId,
} from '../../../core';
import { executeBoardCommand } from '../../../data';
import { countOnBoard } from './documentUsage';

describe('где лежит документ', () => {
  it('считает живые карточки документа на доске, а не чужие и не удалённые', () => {
    const doc = new Y.Doc();
    const environment = { clock: createManualClock(1), ids: createSequentialIdGenerator('el') };
    const boardId = 'board-000001' as BoardId; // id в тесте заведомо корректный
    const card = (documentId: string) => {
      const result = executeBoardCommand(
        doc,
        boardId,
        {
          kind: 'createElement',
          type: 'document',
          placement: { x: 0, y: 0, width: 280, height: 200 },
          data: { documentId, blockId: null, view: 'text' },
        },
        environment,
      );
      return result.ok ? (result.value.createdId ?? '') : '';
    };
    card('doc-000001');
    const removed = card('doc-000001');
    card('doc-000002');
    executeBoardCommand(
      doc,
      boardId,
      { kind: 'deleteElements', elementIds: [ElementIdSchema.parse(removed)] },
      environment,
    );
    expect(countOnBoard(doc, 'doc-000001')).toBe(1);
    expect(countOnBoard(doc, 'doc-000002')).toBe(1);
    expect(countOnBoard(doc, 'doc-000003')).toBe(0);
  });
});
