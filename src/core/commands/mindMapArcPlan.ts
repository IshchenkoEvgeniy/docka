import { err, ok, type Result } from '../result';
import type { MindMapForest } from '../mindMap';
import type { MindMapLinkPlan } from './mindMapBranchPlan';

/** Предел названия арки — как в схеме MindMapArcSchema. */
export const MIND_MAP_ARC_TITLE_LIMIT = 200;

const cleanTitle = (title: string): string => title.trim().slice(0, MIND_MAP_ARC_TITLE_LIMIT);

/** Участники арки узла: братья с той же группой (арка не выходит за одного родителя). */
export function arcMembers(forest: MindMapForest, id: string): string[] {
  const node = forest.nodes.get(id);
  const group = node?.link.arc?.group;
  if (node?.parentId === undefined || node.parentId === null || group === undefined) return [];
  const siblings = forest.nodes.get(node.parentId)?.children ?? [];
  return siblings.filter((sibling) => forest.nodes.get(sibling)?.link.arc?.group === group);
}

/** Новая арка вокруг соседних веток одного родителя; прежние арки этих веток заменяются. */
export function planArc(
  forest: MindMapForest,
  ids: readonly string[],
  title: string,
  group: string,
): Result<MindMapLinkPlan> {
  const [first] = ids;
  if (first === undefined) return err('Нет веток для арки');
  const parentId = forest.nodes.get(first)?.parentId;
  for (const id of ids) {
    const node = forest.nodes.get(id);
    if (node === undefined) return err('Это не узел майнд-карты');
    if (node.parentId === null) return err('Корень карты не входит в арку');
    if (node.parentId !== parentId) return err('В арку входят только ветки одного родителя');
  }
  const arc = { group, title: cleanTitle(title) };
  return ok({
    patches: ids.map((id) => ({ id, changes: { tree: { arc } } })),
    relayout: [first],
  });
}

/** Новое название у всех участников арки — одной транзакцией. */
export function planArcRename(
  forest: MindMapForest,
  id: string,
  title: string,
): Result<MindMapLinkPlan> {
  const members = arcMembers(forest, id);
  const group = forest.nodes.get(id)?.link.arc?.group;
  if (members.length === 0 || group === undefined) return err('Узел не входит в арку');
  const arc = { group, title: cleanTitle(title) };
  return ok({
    patches: members.map((member) => ({ id: member, changes: { tree: { arc } } })),
    relayout: [id],
  });
}

/** Убрать арку целиком: рамка исчезает, ветки остаются на месте в карте. */
export function planArcRemoval(forest: MindMapForest, id: string): Result<MindMapLinkPlan> {
  const members = arcMembers(forest, id);
  if (members.length === 0) return err('Узел не входит в арку');
  return ok({
    patches: members.map((member) => ({ id: member, changes: { tree: { arc: null } } })),
    relayout: [id],
  });
}
