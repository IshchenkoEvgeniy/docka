import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import type { Rect } from '../../canvas';
import {
  createManualClock,
  createSequentialIdGenerator,
  plainToRichText,
  type BoardId,
  type ElementId,
} from '../../core';
import { createNote, deleteSelection, nudgeSelection } from './boardActions';
import { copySelection, deleteCopied, duplicateSelection } from './copySelection';
import { createGestureHandlers } from './gestureHandlers';
import { createBoardModel, type BoardModel } from './model';

let current: BoardModel | undefined;
afterEach(() => {
  current?.destroy();
  current?.doc.destroy();
});

function setup() {
  const model = createBoardModel(new Y.Doc(), 'board-0001' as BoardId, {
    clock: createManualClock(1),
    ids: createSequentialIdGenerator('el'),
  }); // корректный id
  current = model;
  const rects = new Map<string, Rect>();
  const handlers = createGestureHandlers(model, {
    getCamera: () => ({ offsetX: 0, offsetY: 0, zoom: 1 }),
    getVisibleRect: () => null,
    measure: (id) => rects.get(id) ?? null,
    openMenu: () => undefined,
  });
  const create = (type: string, rect: Rect, text = '', parentId?: ElementId): ElementId => {
    const id = model.run({
      kind: 'createElement',
      type,
      placement: rect,
      data: {},
      ...(parentId === undefined ? {} : { parentId }),
      ...(text === '' ? {} : { richText: plainToRichText(text) }),
    })?.createdId;
    if (id === undefined) throw new Error('не создан');
    return id as ElementId; // id нового элемента
  };
  const element = (id: string) => {
    const found = model.elements.getSnapshot().get(id);
    if (found === undefined) throw new Error('нет элемента');
    return found;
  };
  const select = (...ids: string[]) => {
    model.interaction.setState({ selection: new Set(ids), connectionSelection: new Set() });
  };
  /** Колонка с карточками: порядок в y, место на экране — в rects, как у DOM. */
  const column = (texts: readonly string[]) => {
    const id = create('column', { x: 1000, y: 500, width: 280, height: 400 });
    rects.set(id, { x: 1000, y: 500, width: 280, height: 400 });
    const cards = texts.map((text, index) => {
      const card = create('note', { x: 0, y: (index + 1) * 16, width: 240, height: 60 }, text, id);
      rects.set(card, { x: 1020, y: 560 + index * 80, width: 240, height: 60 });
      return card;
    });
    return { id, cards };
  };
  const orderIn = (columnId: string) =>
    [...model.elements.getSnapshot().values()]
      .filter((item) => item.parentId === columnId)
      .sort((a, b) => a.y - b.y)
      .map((item) => item.id);
  return { model, handlers, create, element, select, column, orderIn };
}

function nth<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error('нет элемента');
  return item;
}

describe('карточки колонок', () => {
  it('Ctrl+D оставляет копию в той же колонке сразу за оригиналом', () => {
    const { model, select, column, orderIn } = setup();
    const { id, cards } = column(['а', 'б']);
    select(nth(cards, 0));
    duplicateSelection(model);
    const order = orderIn(id);
    expect(order).toHaveLength(3);
    expect([order[0], order[2]]).toEqual(cards);
  });

  it('копия карточек без колонки ложится столбцом у колонки, а не стопкой', () => {
    const { model, select, column } = setup();
    select(...column(['а', 'б']).cards);
    const [a, b] = copySelection(model)?.payload.elements ?? [];
    expect(a?.x).toBe(1000);
    expect((b?.y ?? 0) - (a?.y ?? 0)).toBeGreaterThanOrEqual(60);
  });

  it('закреплённая карточка не мешает положить в колонку новую', () => {
    const { model, handlers, create, element, select, column, orderIn } = setup();
    const { id, cards } = column(['а', 'б']);
    model.run({ kind: 'updateElements', elementIds: [nth(cards, 0)], changes: { locked: true } });
    const note = create('note', { x: 0, y: 0, width: 240, height: 60 }, 'в');
    select(note);
    handlers.startMove();
    handlers.updateMove({ x: 1020, y: 600 });
    handlers.endMove(true);
    expect(element(note).parentId).toBe(id);
    expect(orderIn(id)).toEqual([cards[0], note, cards[1]]);
  });
});

describe('вырезание, ветки и отмена', () => {
  it('ветка, взятая рамкой, цепляется к узлу целиком и не расплющивается', () => {
    const { model, handlers, create, element, select } = setup();
    const size = { width: 100, height: 40 };
    const target = create('note', { x: 0, y: 0, ...size }, 'цель');
    const root = create('note', { x: 0, y: 1000, ...size }, 'ветка');
    const child = create('note', { x: 300, y: 1000, ...size }, 'лист');
    const extra = create('note', { x: 300, y: 0, ...size }, 'сосед');
    model.run({ kind: 'makeMindMapRoot', elementId: target });
    model.run({ kind: 'makeMindMapRoot', elementId: root });
    model.run({ kind: 'attachToMindMap', elementIds: [child], parentId: root });
    model.run({ kind: 'attachToMindMap', elementIds: [extra], parentId: target });
    select(root, child);
    handlers.startMove();
    const drag = { from: element(root), to: element(target), leaf: element(child) };
    const middle = (drag.from.x + drag.leaf.x + drag.leaf.width) / 2;
    const top = Math.min(drag.from.y, drag.leaf.y);
    const bottom = Math.max(drag.from.y + drag.from.height, drag.leaf.y + drag.leaf.height);
    handlers.updateMove({
      x: drag.to.x + drag.to.width / 2 - middle,
      y: drag.to.y + drag.to.height / 2 - (top + bottom) / 2,
    });
    handlers.endMove(true);
    const { forest } = model.mindMaps.getSnapshot();
    expect(forest.nodes.get(root)?.parentId).toBe(target);
    expect(forest.nodes.get(child)?.parentId).toBe(root);
  });

  it('вырезание рамки забирает и её содержимое: вставка его не удваивает', () => {
    const { model, create, select } = setup();
    const frame = create('frame', { x: 0, y: 0, width: 600, height: 600 });
    create('note', { x: 50, y: 50, width: 100, height: 40 });
    select(frame);
    expect(copySelection(model)?.payload.elements).toHaveLength(2);
    deleteCopied(model);
    expect(model.elements.getSnapshot().size).toBe(0);
    model.undo.undo();
    expect(model.elements.getSnapshot().size).toBe(2);
  });

  it('отменённая стрелка не остаётся выделенной', () => {
    const { model, create } = setup();
    const from = create('note', { x: 0, y: 0, width: 100, height: 40 });
    const arrow = model.run({
      kind: 'createConnection',
      from: { kind: 'element', elementId: from, side: 'auto' },
      to: { kind: 'point', x: 500, y: 500 },
    })?.createdId;
    if (arrow === undefined) throw new Error('нет стрелки');
    model.interaction.setState({ selection: new Set(), connectionSelection: new Set([arrow]) });
    model.undo.undo();
    expect(model.interaction.getState().connectionSelection.size).toBe(0);
    deleteSelection(model);
    expect(model.elements.getSnapshot().size).toBe(1);
  });

  it('вложенное действие отменяется вместе с внешним одним шагом', () => {
    const { model, create } = setup();
    model.undo.batch(() => {
      create('note', { x: 0, y: 0, width: 100, height: 40 });
      model.undo.batch(() => {
        create('note', { x: 0, y: 100, width: 100, height: 40 });
      });
      create('note', { x: 0, y: 200, width: 100, height: 40 });
    });
    model.undo.undo();
    expect(model.elements.getSnapshot().size).toBe(0);
  });
});

describe('проведение стрелки', () => {
  it('рамка, созданная позже карточки, не перехватывает стрелку', () => {
    const { model, handlers, create } = setup();
    const from = create('note', { x: 0, y: 0, width: 100, height: 40 });
    const card = create('note', { x: 600, y: 600, width: 100, height: 40 });
    create('frame', { x: 500, y: 500, width: 400, height: 400 });
    handlers.startConnect(from);
    handlers.endConnect(true, { x: 650, y: 620 });
    const [arrow] = [...model.connections.getSnapshot().values()];
    expect(arrow?.to).toMatchObject({ kind: 'element', elementId: card });
  });

  it('отпускание у кружка или над своей карточкой ничего не создаёт', () => {
    const { model, handlers, create } = setup();
    const from = create('note', { x: 0, y: 0, width: 300, height: 100 });
    for (const point of [
      { x: 348, y: 50 },
      { x: 20, y: 90 },
    ]) {
      handlers.startConnect(from);
      handlers.endConnect(true, point);
    }
    expect(model.connections.getSnapshot().size).toBe(0);
  });

  it('Alt при переносе: без прилипания к соседям', () => {
    const { model, handlers, create, select, element } = setup();
    create('note', { x: 300, y: 0, width: 200, height: 60 });
    const moved = create('note', { x: 0, y: 200, width: 200, height: 60 });
    select(moved);
    handlers.startMove();
    handlers.updateMove({ x: 297, y: 0 }, true);
    handlers.endMove(true);
    expect(element(moved).x).toBe(297);
    model.undo.undo();
    handlers.startMove();
    handlers.updateMove({ x: 297, y: 0 }, false);
    handlers.endMove(true);
    expect(element(moved).x).toBe(300);
  });

  it('нажатия стрелки подряд отменяются одним шагом', () => {
    const { model, create, select, element } = setup();
    const id = create('note', { x: 0, y: 0, width: 200, height: 60 });
    select(id);
    nudgeSelection(model, 1, 0);
    nudgeSelection(model, 1, 0);
    nudgeSelection(model, 1, 0);
    expect(element(id).x).toBe(3);
    model.undo.undo();
    expect(element(id).x).toBe(0);
  });

  it('новая карточка выключает карандаш', () => {
    const { model } = setup();
    model.drawing.setState({ mode: 'pen' });
    createNote(model, { x: 0, y: 0 });
    expect(model.drawing.getState().mode).toBeNull();
  });

  it('двойной щелчок по карточке в обзоре не создаёт заметку поверх неё', () => {
    const { model, handlers, create } = setup();
    create('note', { x: 0, y: 0, width: 200, height: 60 });
    handlers.doubleClickBackground({ x: 50, y: 30 });
    expect(model.elements.getSnapshot().size).toBe(1);
    handlers.doubleClickBackground({ x: 500, y: 500 });
    expect(model.elements.getSnapshot().size).toBe(2);
  });
});
