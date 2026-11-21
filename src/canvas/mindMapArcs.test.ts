import { describe, expect, it } from 'vitest';
import {
  MIND_MAP_ARC_LABEL,
  MIND_MAP_ARC_PADDING,
  type BoardElement,
  type ElementId,
  type MindMapArc,
} from '../core';
import { mindMapArcFrames } from './mindMapArcs';

interface Spec {
  readonly parent: string | null;
  readonly order?: number;
  readonly y?: number;
  readonly arc?: MindMapArc;
}

const element = (id: string, spec: Spec): BoardElement => ({
  id: id as ElementId, // тестовые id
  boardId: 'board-test' as BoardElement['boardId'],
  type: 'note',
  x: spec.parent === null ? 0 : 300,
  y: spec.y ?? 0,
  width: 100,
  height: 40,
  z: 0,
  parentId: null,
  color: 'green',
  locked: false,
  tags: {},
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  data: {},
  tree: {
    parentId: spec.parent as ElementId | null, // тестовые id
    order: spec.order ?? 0,
    collapsed: false,
    offset: null,
    ...(spec.arc === undefined ? {} : { arc: spec.arc }),
  },
});

const map = (...items: BoardElement[]) => new Map(items.map((item) => [item.id, item]));
const act = { group: 'act-one', title: 'Акт 1' };

describe('рамки арок', () => {
  it('рамка охватывает ветки группы с полем и строкой названия', () => {
    const frames = mindMapArcFrames(
      map(
        element('root', { parent: null }),
        element('a', { parent: 'root', order: 0, y: 0, arc: act }),
        element('b', { parent: 'root', order: 1, y: 100, arc: act }),
        element('c', { parent: 'root', order: 2, y: 200 }),
      ),
    );
    expect(frames).toHaveLength(1);
    expect(frames[0]).toMatchObject({ title: 'Акт 1', color: 'green' });
    expect(frames[0]?.rect).toEqual({
      x: 300 - MIND_MAP_ARC_PADDING,
      y: -MIND_MAP_ARC_PADDING - MIND_MAP_ARC_LABEL,
      width: 100 + MIND_MAP_ARC_PADDING * 2,
      height: 140 + MIND_MAP_ARC_PADDING * 2 + MIND_MAP_ARC_LABEL,
    });
  });

  it('группа не подряд — две рамки, название только у первой; без арок — ничего', () => {
    const frames = mindMapArcFrames(
      map(
        element('root', { parent: null }),
        element('a', { parent: 'root', order: 0, arc: act }),
        element('b', { parent: 'root', order: 1, y: 100 }),
        element('c', { parent: 'root', order: 2, y: 200, arc: act }),
      ),
    );
    expect(frames.map((frame) => frame.title)).toEqual(['Акт 1', null]);
    expect(mindMapArcFrames(map(element('root', { parent: null })))).toEqual([]);
  });
});
