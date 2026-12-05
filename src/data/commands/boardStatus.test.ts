import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  BoardSchema,
  createManualClock,
  createSequentialIdGenerator,
  type BoardId,
  type ProjectCommand,
} from '../../core';
import { readBoards } from '../projectDocument';
import { createRecord } from '../yjsRecords';
import { executeProjectCommand } from './projectCommands';
import { prepareRecordPatch } from './recordPatch';

const ROOT = 'board-root' as BoardId; // заведомо корректный id

/** Запись доски, как её писало приложение до ADR 0017: без status и foundation. */
function projectWithOldBoard(): Y.Doc {
  const doc = new Y.Doc();
  doc.getMap<unknown>('boards').set(
    ROOT,
    createRecord({
      id: ROOT,
      title: 'Шахта',
      parentId: null,
      icon: null,
      color: 'default',
      background: 'dots',
      tags: {},
      createdAt: 0,
      updatedAt: 0,
      deletedAt: null,
    }),
  );
  return doc;
}

function run(doc: Y.Doc, command: ProjectCommand) {
  return executeProjectCommand(doc, command, {
    clock: createManualClock(5000),
    ids: createSequentialIdGenerator('obj'),
  });
}

const rootOf = (doc: Y.Doc) => readBoards(doc).items.find((board) => board.id === ROOT);

describe('статус доски (ADR 0017)', () => {
  it('старая доска читается без статуса и без отметки «основа»', () => {
    const doc = projectWithOldBoard();
    expect(readBoards(doc).invalid).toEqual([]);
    expect(rootOf(doc)).toMatchObject({ status: null, foundation: false });
  });

  it('статус и отметка ставятся, статус снимается, неизвестный статус отклоняется', () => {
    const doc = projectWithOldBoard();
    const set = run(doc, {
      kind: 'updateBoard',
      boardId: ROOT,
      changes: { status: 'inProgress', foundation: true },
    });
    expect(set.ok).toBe(true);
    expect(rootOf(doc)).toMatchObject({ status: 'inProgress', foundation: true, updatedAt: 5000 });
    run(doc, { kind: 'updateBoard', boardId: ROOT, changes: { status: null } });
    expect(rootOf(doc)).toMatchObject({ status: null, foundation: true });
    const before = Y.encodeStateAsUpdate(doc);
    const wrong = run(doc, {
      kind: 'updateBoard',
      boardId: ROOT,
      changes: { status: 'archived' as 'done' }, // намеренно неверное значение
    });
    expect(wrong.ok).toBe(false);
    expect(Y.encodeStateAsUpdate(doc)).toEqual(before);
  });

  it('статус с телефона и отметка с ПК сливаются без потерь', () => {
    const pc = projectWithOldBoard();
    const phone = new Y.Doc();
    Y.applyUpdate(phone, Y.encodeStateAsUpdate(pc));
    run(phone, { kind: 'updateBoard', boardId: ROOT, changes: { status: 'done' } });
    run(pc, { kind: 'updateBoard', boardId: ROOT, changes: { foundation: true } });
    Y.applyUpdate(pc, Y.encodeStateAsUpdate(phone));
    Y.applyUpdate(phone, Y.encodeStateAsUpdate(pc));
    expect(rootOf(pc)).toMatchObject({ status: 'done', foundation: true });
    expect(rootOf(phone)).toEqual(rootOf(pc));
  });

  it('правка старым приложением (схема без новых полей) не стирает статус', () => {
    const doc = projectWithOldBoard();
    run(doc, { kind: 'updateBoard', boardId: ROOT, changes: { status: 'ready' } });
    const oldSchema = BoardSchema.omit({ status: true, foundation: true });
    const boards = doc.getMap<unknown>('boards');
    const rename = prepareRecordPatch(boards, ROOT, oldSchema, { title: 'Шахта 2' }, 'нет');
    if (!rename.ok) throw new Error(rename.error);
    doc.transact(rename.value);
    expect(rootOf(doc)).toMatchObject({ title: 'Шахта 2', status: 'ready' });
  });
});
