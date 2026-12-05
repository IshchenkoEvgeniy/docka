import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  createManualClock,
  createSequentialIdGenerator,
  type BoardId,
  type ElementId,
} from '../../core';
import { executeBoardCommand } from '../../data';
import type { MenuEntry } from '../../ui';
import { activateElement } from './boardActions';
import { elementLinks } from './elementLinks';
import { elementTypeEntries } from './elementMenu';
import { NO_HOST } from './host';
import { createBoardModel } from './model';

const BOARD = 'board-panel' as BoardId; // заведомо корректный id

function setup() {
  const environment = { clock: createManualClock(1), ids: createSequentialIdGenerator('el') };
  const doc = new Y.Doc();
  const created = executeBoardCommand(
    doc,
    BOARD,
    {
      kind: 'createElements',
      elements: [
        {
          type: 'section',
          data: { title: 'Отрисовка' },
          placement: { x: 0, y: 0, width: 240, height: 56 },
        },
        { type: 'note', data: {}, placement: { x: 0, y: 100, width: 200, height: 80 } },
      ],
    },
    environment,
  );
  const [sectionId = '', noteId = ''] = created.ok ? (created.value.createdIds ?? []) : [];
  const model = createBoardModel(doc, BOARD, environment, NO_HOST);
  return { model, sectionId, noteId };
}

const ids = (entries: readonly MenuEntry[]) =>
  entries.flatMap((entry) => (entry.kind === 'action' ? [entry.id] : []));

describe('окно элемента (activate = panel)', () => {
  it('двойной щелчок по секции открывает её окно, а не правку текста', () => {
    const { model, sectionId } = setup();
    activateElement(model, sectionId);
    expect(model.overlay.getState().panelId).toBe(sectionId);
    expect(model.interaction.getState().editingId).toBeNull();
  });

  it('пункт «Открыть» есть только у типов с окном', () => {
    const { model, sectionId, noteId } = setup();
    const section = model.elements.getSnapshot().get(sectionId);
    const note = model.elements.getSnapshot().get(noteId);
    if (section === undefined || note === undefined) throw new Error('нет элементов');
    const entries = elementTypeEntries(model, section);
    expect(ids(entries)).toContain('openPanel');
    expect(ids(elementTypeEntries(model, note))).not.toContain('openPanel');
    const open = entries.find((entry) => entry.kind === 'action' && entry.id === 'openPanel');
    if (open?.kind === 'action') open.onSelect();
    expect(model.overlay.getState().panelId).toBe(sectionId);
  });
});

describe('связи элемента для окна', () => {
  it('входящие и исходящие стрелки, без повторов, удалённых и петель', () => {
    const { model, sectionId, noteId } = setup();
    const created = model.run({
      kind: 'createElements',
      elements: [
        {
          type: 'section',
          data: { title: 'Свет' },
          placement: { x: 400, y: 0, width: 240, height: 56 },
        },
      ],
    });
    const lightId = created?.createdId ?? '';
    const end = (id: string) => ({
      kind: 'element' as const, // литерал вида конца
      elementId: id as ElementId, // id созданных выше элементов
      side: 'auto' as const, // литерал стороны
    });
    model.run({ kind: 'createConnection', from: end(noteId), to: end(sectionId) });
    model.run({ kind: 'createConnection', from: end(sectionId), to: end(lightId) });
    model.run({ kind: 'createConnection', from: end(sectionId), to: end(lightId) });
    model.run({ kind: 'createConnection', from: end(sectionId), to: end(sectionId) });
    const links = () =>
      elementLinks(model, sectionId, model.connections.getSnapshot(), model.elements.getSnapshot());
    expect(links().incoming.map((item) => item.id)).toEqual([noteId]);
    expect(links().outgoing).toEqual([{ id: lightId, title: 'Свет', typeLabel: 'Секция' }]);
    expect(links().incoming[0]?.typeLabel).toBe('Заметка');
    model.run({ kind: 'deleteElements', elementIds: [lightId as ElementId] }); // id создан выше
    expect(links().outgoing).toEqual([]);
  });
});
