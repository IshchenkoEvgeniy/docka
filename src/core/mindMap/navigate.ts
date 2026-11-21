import type { MindMapDirection, MindMapSide } from '../model';
import type { MindMapForest, MindMapNode } from './forest';

/** Стрелка на клавиатуре: куда перейти от узла по видимой карте. */
export type MindMapArrow = 'left' | 'right' | 'up' | 'down';

const sideOf = (node: MindMapNode | undefined): MindMapSide => node?.link.side ?? 'right';

/** Направление карты, в которой лежит узел. */
function directionOf(forest: MindMapForest, node: MindMapNode): MindMapDirection {
  return forest.nodes.get(node.rootId)?.link.direction ?? 'right';
}

/**
 * Соседи по ряду: братья узла. У веток корня «в обе стороны» — только братья своей стороны,
 * потому что на экране стороны — два отдельных ряда.
 */
export function siblingsOf(forest: MindMapForest, id: string): readonly string[] {
  const node = forest.nodes.get(id);
  if (node?.parentId === undefined || node.parentId === null) return [];
  const parent = forest.nodes.get(node.parentId);
  if (parent === undefined) return [];
  if (parent.parentId !== null || parent.link.direction !== 'both') return parent.children;
  const side = sideOf(node);
  return parent.children.filter((child) => sideOf(forest.nodes.get(child)) === side);
}

/** Сторона ветки «в обе стороны»: по ветке корня, в которой лежит узел. */
function branchSide(forest: MindMapForest, node: MindMapNode): MindMapSide {
  let current = node;
  for (;;) {
    if (current.parentId === null) return 'right';
    const parent = forest.nodes.get(current.parentId);
    if (parent === undefined) return 'right';
    if (parent.parentId === null) return sideOf(current);
    current = parent;
  }
}

/** Куда растут ветки узла на экране и куда идут соседи. */
function axesOf(forest: MindMapForest, node: MindMapNode) {
  const direction = directionOf(forest, node);
  if (direction === 'down')
    return { outward: 'down', inward: 'up', previous: 'left', next: 'right' };
  const left =
    direction === 'both' && node.parentId !== null && branchSide(forest, node) === 'left';
  return left
    ? { outward: 'left', inward: 'right', previous: 'up', next: 'down' }
    : { outward: 'right', inward: 'left', previous: 'up', next: 'down' };
}

function firstChild(forest: MindMapForest, node: MindMapNode, arrow: MindMapArrow): string | null {
  if (node.link.collapsed) return null;
  const bothRoot = node.parentId === null && node.link.direction === 'both';
  if (!bothRoot) return node.children[0] ?? null;
  if (arrow !== 'left' && arrow !== 'right') return null;
  return node.children.find((child) => sideOf(forest.nodes.get(child)) === arrow) ?? null;
}

/**
 * Узел, к которому переходит выделение по стрелке: к родителю, к первой видимой ветке
 * или к соседу по ряду. null — в эту сторону идти некуда.
 */
export function mindMapNeighbor(
  forest: MindMapForest,
  id: string,
  arrow: MindMapArrow,
): string | null {
  const node = forest.nodes.get(id);
  if (node === undefined) return null;
  if (node.parentId === null && node.link.direction === 'both')
    return firstChild(forest, node, arrow);
  const axes = axesOf(forest, node);
  if (arrow === axes.outward) return firstChild(forest, node, arrow);
  if (arrow === axes.inward) return node.parentId;
  const siblings = siblingsOf(forest, id);
  const index = siblings.indexOf(id);
  const step = arrow === axes.next ? 1 : -1;
  return siblings[index + step] ?? null;
}
