import { describe, expect, it } from 'vitest';
import type { ElementId, MindMapLink } from '../model';
import { buildMindMapForest, type MindMapInput } from './forest';
import { countWords, mindMapOutlineRows } from './outlineRows';

const node = (id: string, parent: string | null, order = 0, collapsed = false): MindMapInput => {
  const tree: MindMapLink = {
    parentId: parent as ElementId | null, // тестовые id в допустимом формате
    order,
    collapsed,
    offset: null,
  };
  return { id, deletedAt: null, tree };
};

const link = (input: MindMapInput): MindMapLink => {
  if (input.tree === undefined || input.tree === null) throw new Error('нет tree');
  return input.tree;
};

describe('структура карты', () => {
  it('порядок чтения, уровни и номера; свёрнутые ветки — скрытые строки', () => {
    const forest = buildMindMapForest([
      node('story', null),
      node('act-1', 'story', 0, true),
      node('scene-a', 'act-1', 0),
      node('scene-b', 'act-1', 1),
      node('act-2', 'story', 1),
      node('scene-c', 'act-2', 0),
    ]);
    const rows = mindMapOutlineRows(forest, 'story');
    expect(rows.map((row) => [row.id, row.depth, row.number, row.hidden])).toEqual([
      ['story', 0, '', false],
      ['act-1', 1, '1', false],
      ['scene-a', 2, '1.1', true],
      ['scene-b', 2, '1.2', true],
      ['act-2', 1, '2', false],
      ['scene-c', 2, '2.1', false],
    ]);
    expect(rows[1]?.collapsed).toBe(true);
    expect(rows.every((row) => row.arcTitle === null)).toBe(true);
  });

  it('ветка как корень структуры — нумерация от неё', () => {
    const forest = buildMindMapForest([
      node('story', null),
      node('act', 'story'),
      node('scene', 'act'),
    ]);
    expect(mindMapOutlineRows(forest, 'act').map((row) => row.number)).toEqual(['', '1']);
    expect(mindMapOutlineRows(forest, 'missing')).toEqual([]);
  });

  it('название арки — у первой ветки каждого отрезка группы', () => {
    const withArc = (input: MindMapInput, title: string): MindMapInput => ({
      ...input,
      tree: { ...link(input), arc: { group: 'act-one', title } },
    });
    const forest = buildMindMapForest([
      node('story', null),
      withArc(node('a', 'story', 0), 'Акт 1'),
      withArc(node('b', 'story', 1), 'Акт 1'),
      node('c', 'story', 2),
      withArc(node('d', 'story', 3), 'Акт 1'),
    ]);
    expect(mindMapOutlineRows(forest, 'story').map((row) => row.arcTitle)).toEqual([
      null,
      'Акт 1',
      null,
      null,
      'Акт 1',
    ]);
  });

  it('слова: русский и английский текст, дефис и апостроф, числа', () => {
    expect(countWords('Кузнец пропал в 3 часа ночи.')).toBe(6);
    expect(countWords('Северо-западная башня, rock’n’roll')).toBe(3);
    expect(countWords('  — … ')).toBe(0);
  });
});
