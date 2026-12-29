import { err, ok, type Result } from '../result';
import { branchOf, siblingsOf, type MindMapForest } from '../mindMap';

/**
 * Планы команд, которые меняют только поля `tree` уже существующих узлов: порядок среди
 * соседей и свёрнутость веток. Форма совпадает с частью MindMapPlan.
 */
export interface MindMapLinkPlan {
  readonly patches: { readonly id: string; readonly changes: Record<string, unknown> }[];
  readonly relayout: string[];
}

const NOT_NODE = 'Это не узел майнд-карты';

/**
 * Узел меняется местами с соседом по ряду: новый порядок — середина между соседом и
 * следующим за ним, поэтому правки двух устройств сливаются без перенумерации братьев.
 */
export function planSiblingMove(
  forest: MindMapForest,
  id: string,
  step: -1 | 1,
): Result<MindMapLinkPlan> {
  const node = forest.nodes.get(id);
  if (node === undefined) return err(NOT_NODE);
  if (node.parentId === null) return err('У корня нет соседних веток');
  const siblings = siblingsOf(forest, id);
  const index = siblings.indexOf(id);
  const orderAt = (at: number): number | undefined => {
    const sibling = siblings[at];
    return sibling === undefined ? undefined : forest.nodes.get(sibling)?.link.order;
  };
  const neighbor = orderAt(index + step);
  if (neighbor === undefined) return err(step < 0 ? 'Ветка уже первая' : 'Ветка уже последняя');
  const beyond = orderAt(index + step * 2);
  // Равный порядок (ветки добавили на двух устройствах сразу) серединой не сдвинуть.
  if (neighbor === node.link.order || neighbor === beyond) {
    const next = siblings.filter((sibling) => sibling !== id);
    next.splice(index + step, 0, id);
    return ok({
      patches: next.map((sibling, order) => ({ id: sibling, changes: { tree: { order } } })),
      relayout: [id],
    });
  }
  const order = beyond === undefined ? neighbor + step : (neighbor + beyond) / 2;
  return ok({ patches: [{ id, changes: { tree: { order } } }], relayout: [id] });
}

/**
 * Свернуть или развернуть ветку целиком. Сворачиваются вложенные ветки, а сам узел остаётся
 * открытым — видно первый уровень. Разворачивается узел со всеми вложенными.
 */
export function planBranchCollapse(
  forest: MindMapForest,
  id: string,
  collapsed: boolean,
): Result<MindMapLinkPlan> {
  if (!forest.nodes.has(id)) return err(NOT_NODE);
  const patches: MindMapLinkPlan['patches'] = [];
  for (const nodeId of branchOf(forest, id)) {
    const node = forest.nodes.get(nodeId);
    if (node === undefined || node.children.length === 0) continue;
    const next = collapsed && nodeId !== id;
    if (node.link.collapsed !== next)
      patches.push({ id: nodeId, changes: { tree: { collapsed: next } } });
  }
  return ok({ patches, relayout: [id] });
}

/** Развернуть свёрнутых предков узла, чтобы он стал виден (переход из поиска). */
export function planReveal(forest: MindMapForest, id: string): Result<MindMapLinkPlan> {
  const node = forest.nodes.get(id);
  if (node === undefined) return err(NOT_NODE);
  const patches: MindMapLinkPlan['patches'] = [];
  for (let parentId = node.parentId; parentId !== null;) {
    const parent = forest.nodes.get(parentId);
    if (parent === undefined) break;
    if (parent.link.collapsed)
      patches.push({ id: parentId, changes: { tree: { collapsed: false } } });
    parentId = parent.parentId;
  }
  return ok({ patches, relayout: [id] });
}
