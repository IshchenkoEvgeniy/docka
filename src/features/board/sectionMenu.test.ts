import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  createManualClock,
  createSequentialIdGenerator,
  type BoardElement,
  type BoardId,
  type ProjectCommand,
} from '../../core';
import { executeProjectCommand, insertBoard, readBoards } from '../../data';
import type { BoardDirectory } from '../../elements';
import type { MenuEntry } from '../../ui';
import { elementTypeEntries } from './elementMenu';
import { NO_HOST, type BoardHost } from './host';
import { createBoardModel, type BoardModel } from './model';

const ROOT = 'board-root' as BoardId; // заведомо корректный id

function setup(withProject = true) {
  const environment = { clock: createManualClock(1), ids: createSequentialIdGenerator('el') };
  const projectDoc = new Y.Doc();
  insertBoard(projectDoc, {
    id: ROOT,
    title: 'Карта',
    parentId: null,
    icon: null,
    color: 'default',
    background: 'dots',
    tags: {},
    status: null,
    foundation: false,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
  });
  const run = (command: ProjectCommand) => executeProjectCommand(projectDoc, command, environment);
  const created = run({ kind: 'createBoard', parentId: ROOT, title: 'Отрисовка' });
  const section = (created.ok ? created.value.createdId : '') as BoardId; // создана выше
  const boards: BoardDirectory = {
    subscribe: () => () => undefined,
    get: (id) => {
      const board = readBoards(projectDoc).items.find((item) => item.id === id);
      return board === undefined
        ? null
        : {
            title: board.title,
            deleted: board.deletedAt !== null,
            status: board.status,
            foundation: board.foundation,
          };
    },
  };
  const host: BoardHost = withProject
    ? {
        ...NO_HOST,
        boards,
        markSection: (boardId, changes) => {
          run({ kind: 'updateBoard', boardId, changes });
        },
      }
    : { ...NO_HOST, boards };
  const model = createBoardModel(new Y.Doc(), ROOT, environment, host);
  const placement = { x: 0, y: 0, width: 240, height: 200 };
  model.run({ kind: 'createElement', type: 'board', placement, data: { boardId: section } });
  model.run({ kind: 'createElement', type: 'note', placement, data: {} });
  const byType = (type: string) =>
    [...model.elements.getSnapshot().values()].find((element) => element.type === type);
  const sectionBoard = () => readBoards(projectDoc).items.find((board) => board.id === section);
  return { model, run, section, byType, sectionBoard };
}

function select(model: BoardModel, element: BoardElement | undefined, id: string): void {
  if (element === undefined) throw new Error('нет элемента');
  const entry = elementTypeEntries(model, element).find((item) => item.id === id);
  if (entry?.kind !== 'action') throw new Error(`нет пункта ${id}`);
  entry.onSelect();
}

const labels = (entries: readonly MenuEntry[]) =>
  entries.flatMap((entry) => (entry.kind === 'action' ? [entry.label.trim()] : []));

describe('меню статуса секции (ADR 0017)', () => {
  it('карточка доски ставит статус и отметку «основа» её доске, выбранное отмечено', () => {
    const { model, byType, sectionBoard } = setup();
    select(model, byType('board'), 'section-inProgress');
    select(model, byType('board'), 'section-foundation');
    expect(sectionBoard()).toMatchObject({ status: 'inProgress', foundation: true });
    const card = byType('board');
    if (card === undefined) throw new Error('нет карточки');
    expect(labels(elementTypeEntries(model, card))).toEqual(
      expect.arrayContaining([
        '✓ В процессе реализации',
        'В планах',
        '✓ Основа (пунктирная рамка)',
      ]),
    );
    select(model, card, 'section-none');
    select(model, card, 'section-foundation');
    expect(sectionBoard()).toMatchObject({ status: null, foundation: false });
  });

  it('пунктов нет у заметки, у доски в корзине и без проекта', () => {
    const withProject = setup();
    const note = withProject.byType('note');
    if (note === undefined) throw new Error('нет заметки');
    expect(elementTypeEntries(withProject.model, note).some((e) => e.id === 'section')).toBe(false);
    withProject.run({ kind: 'deleteBoard', boardId: withProject.section });
    const card = withProject.byType('board');
    if (card === undefined) throw new Error('нет карточки');
    expect(elementTypeEntries(withProject.model, card).some((e) => e.id === 'section')).toBe(false);
    const alone = setup(false);
    const lonely = alone.byType('board');
    if (lonely === undefined) throw new Error('нет карточки');
    expect(elementTypeEntries(alone.model, lonely).some((e) => e.id === 'section')).toBe(false);
  });
});
