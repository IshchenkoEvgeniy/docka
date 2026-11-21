import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  createManualClock,
  createSequentialIdGenerator,
  plainToRichText,
  type BoardId,
  type ElementId,
} from '../../core';
import { computeHighlight } from './highlight';
import { createBoardModel } from './model';
import { mindMapOutline, toggleMindMapFocus } from './mindMapOutline';

describe('сюжет на майнд-карте: структура и фокус', () => {
  const environment = { clock: createManualClock(1), ids: createSequentialIdGenerator('story') };
  const model = createBoardModel(new Y.Doc(), 'board-story1' as BoardId, environment); // корректный id
  const placement = { x: 0, y: 0, width: 200, height: 40 };
  const create = (text: string): ElementId =>
    (model.run({
      kind: 'createElement',
      type: 'note',
      placement,
      data: {},
      richText: plainToRichText(text),
    })?.createdId ?? '') as ElementId; // id новой заметки
  const branch = (anchorId: ElementId, text: string): ElementId =>
    (model.run({
      kind: 'addMindMapNode',
      anchorId,
      relation: 'child',
      element: { type: 'note', placement, data: {}, richText: plainToRichText(text) },
    })?.createdId ?? '') as ElementId; // id новой ветки
  const story = create('Пропавший кузнец');
  model.run({ kind: 'makeMindMapRoot', elementId: story });
  const actOne = branch(story, 'Акт 1\nГерой приходит в деревню');
  const scene = branch(actOne, 'Таверна у моста');
  const actTwo = branch(story, '');
  const other = create('Заметка не из карты');
  model.run({ kind: 'setMindMapCollapsed', elementId: actOne, collapsed: true });

  it('структура: номера, заголовки по первой строке, слова, свёрнутое — тоже в списке', () => {
    const outline = mindMapOutline(model, scene);
    expect(outline?.rootId).toBe(story);
    expect(outline?.entries.map((entry) => [entry.number, entry.title, entry.hidden])).toEqual([
      ['', 'Пропавший кузнец', false],
      ['1', 'Акт 1', false],
      ['1.1', 'Таверна у моста', true],
      ['2', 'Заметка', false],
    ]);
    expect(outline?.words).toBe(2 + 6 + 3);
    expect(mindMapOutline(model, other)).toBeNull();
  });

  it('фокус на ветке приглушает всё, кроме неё; повтор снимает фокус', () => {
    toggleMindMapFocus(model, actTwo);
    expect(computeHighlight(model, new Map())).toEqual(new Set([actTwo]));
    toggleMindMapFocus(model, story);
    expect(computeHighlight(model, new Map())).toEqual(new Set([story, actOne, actTwo]));
    toggleMindMapFocus(model, story);
    expect(computeHighlight(model, new Map())).toBeNull();
  });
});
