import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  createManualClock,
  createSequentialIdGenerator,
  plainToRichText,
  type BoardId,
  type ElementId,
} from '../../core';
import { fragmentToRich, textOf } from '../richText';
import { executeBoardCommand } from './boardCommands';
import { createUndoHistory } from './undo';

const BOARD = 'board-root' as BoardId; // заведомо корректный id
const environment = { clock: createManualClock(1000), ids: createSequentialIdGenerator('el') };

function section(doc: Y.Doc, richText?: string): ElementId {
  const result = executeBoardCommand(
    doc,
    BOARD,
    {
      kind: 'createElement',
      type: 'section',
      placement: { x: 0, y: 0, width: 240, height: 56 },
      data: { title: 'Секция' },
      ...(richText === undefined ? {} : { richText: plainToRichText(richText) }),
    },
    environment,
  );
  if (!result.ok || result.value.createdId === undefined) throw new Error('нет секции');
  return result.value.createdId as ElementId; // createElement отдаёт id элемента
}

const plain = (doc: Y.Doc, id: ElementId) => {
  const fragment = textOf(doc, id);
  return fragment === null ? null : JSON.stringify(fragmentToRich(fragment));
};

describe('дописать текст элемента (appendText, ADR 0019)', () => {
  it('дописывает в конец существующего текста одним шагом отмены', () => {
    const doc = new Y.Doc();
    const id = section(doc, 'Первый');
    const undo = createUndoHistory(doc, ['elements']);
    const result = executeBoardCommand(
      doc,
      BOARD,
      { kind: 'appendText', elementId: id, richText: plainToRichText('Второй') },
      environment,
    );
    expect(result.ok).toBe(true);
    const text = plain(doc, id) ?? '';
    expect(text.indexOf('Первый')).toBeLessThan(text.indexOf('Второй'));
    undo.undo();
    expect(plain(doc, id)).not.toContain('Второй');
  });

  it('создаёт текст, если его не было; неизвестный элемент — ошибка', () => {
    const doc = new Y.Doc();
    const id = section(doc);
    executeBoardCommand(
      doc,
      BOARD,
      { kind: 'appendText', elementId: id, richText: plainToRichText('Заметка') },
      environment,
    );
    expect(plain(doc, id)).toContain('Заметка');
    const missing = executeBoardCommand(
      doc,
      BOARD,
      { kind: 'appendText', elementId: 'nope' as ElementId, richText: [] }, // проверка ошибки
      environment,
    );
    expect(missing).toEqual({ ok: false, error: 'Элемент не найден' });
  });
});
