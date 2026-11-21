import { describe, expect, it } from 'vitest';
import type { ElementId, MindMapDirection, MindMapLink, MindMapSide } from '../model';
import { buildMindMapForest, type MindMapInput } from './forest';
import { mindMapNeighbor, siblingsOf } from './navigate';

interface Spec {
  readonly parent?: string;
  readonly order?: number;
  readonly direction?: MindMapDirection;
  readonly side?: MindMapSide;
  readonly collapsed?: boolean;
}

const node = (id: string, spec: Spec = {}): MindMapInput => {
  const tree: MindMapLink = {
    parentId: (spec.parent ?? null) as ElementId | null, // тестовые id в допустимом формате
    order: spec.order ?? 0,
    collapsed: spec.collapsed ?? false,
    offset: null,
    ...(spec.direction === undefined ? {} : { direction: spec.direction }),
    ...(spec.side === undefined ? {} : { side: spec.side }),
  };
  return { id, deletedAt: null, tree };
};

/** root → a (a1, a2), b. */
const rightMap = (direction: MindMapDirection = 'right', collapsed = false) =>
  buildMindMapForest([
    node('root', { direction }),
    node('a', { parent: 'root', order: 0, collapsed }),
    node('a1', { parent: 'a', order: 0 }),
    node('a2', { parent: 'a', order: 1 }),
    node('b', { parent: 'root', order: 1 }),
  ]);

describe('переход по карте стрелками', () => {
  it('вправо: к ветке, влево: к родителю, вверх-вниз: к соседям', () => {
    const forest = rightMap();
    expect(mindMapNeighbor(forest, 'root', 'right')).toBe('a');
    expect(mindMapNeighbor(forest, 'a', 'right')).toBe('a1');
    expect(mindMapNeighbor(forest, 'a1', 'left')).toBe('a');
    expect(mindMapNeighbor(forest, 'a1', 'down')).toBe('a2');
    expect(mindMapNeighbor(forest, 'a2', 'up')).toBe('a1');
    expect(mindMapNeighbor(forest, 'a2', 'down')).toBeNull();
    expect(mindMapNeighbor(forest, 'root', 'left')).toBeNull();
  });

  it('карта вниз: ветки — вниз, соседи — влево и вправо', () => {
    const forest = rightMap('down');
    expect(mindMapNeighbor(forest, 'root', 'down')).toBe('a');
    expect(mindMapNeighbor(forest, 'a', 'right')).toBe('b');
    expect(mindMapNeighbor(forest, 'b', 'left')).toBe('a');
    expect(mindMapNeighbor(forest, 'a1', 'up')).toBe('a');
  });

  it('в свёрнутую ветку не заходит', () => {
    expect(mindMapNeighbor(rightMap('right', true), 'a', 'right')).toBeNull();
  });

  it('в обе стороны: от корня — к своей стороне, слева ветки растут влево', () => {
    const forest = buildMindMapForest([
      node('root', { direction: 'both' }),
      node('r', { parent: 'root', order: 0, side: 'right' }),
      node('l', { parent: 'root', order: 1, side: 'left' }),
      node('l2', { parent: 'root', order: 2, side: 'left' }),
      node('l-kid', { parent: 'l' }),
    ]);
    expect(mindMapNeighbor(forest, 'root', 'right')).toBe('r');
    expect(mindMapNeighbor(forest, 'root', 'left')).toBe('l');
    expect(mindMapNeighbor(forest, 'l', 'left')).toBe('l-kid');
    expect(mindMapNeighbor(forest, 'l-kid', 'right')).toBe('l');
    expect(mindMapNeighbor(forest, 'l', 'right')).toBe('root');
    expect(mindMapNeighbor(forest, 'l', 'down')).toBe('l2');
    expect(siblingsOf(forest, 'r')).toEqual(['r']);
  });
});
