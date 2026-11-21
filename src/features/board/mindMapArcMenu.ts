import { arcMembers, type BoardElement, type ElementId } from '../../core';
import type { MenuEntry } from '../../ui';
import { action } from './menuAction';
import { mindMapNode } from './mindMapActions';
import type { BoardModel } from './model';

/** Выделенные узлы — ветки одного родителя (не корни); иначе null. */
function siblingBranches(model: BoardModel, selected: readonly BoardElement[]): string[] | null {
  const nodes = selected.map((element) => mindMapNode(model, element.id));
  const [first] = nodes;
  if (first === undefined || first === null || first.parentId === null) return null;
  const sameParent = nodes.every((node) => node !== null && node.parentId === first.parentId);
  return sameParent ? selected.map((element) => element.id) : null;
}

/**
 * Рамка-арка (ADR 0013): обвести выделенные соседние ветки; у ветки в арке — переименовать
 * или убрать арку.
 */
export function mindMapArcEntries(
  model: BoardModel,
  selected: readonly BoardElement[],
): MenuEntry[] {
  const ids = siblingBranches(model, selected);
  if (ids === null) return [];
  const [only] = ids;
  const inArc =
    only !== undefined &&
    ids.length === 1 &&
    arcMembers(model.mindMaps.getSnapshot().forest, only).length > 0;
  const open = (rename: boolean) => () => {
    model.overlay.setState({ dialog: { kind: 'mindMapArc', elementIds: ids, rename } });
  };
  const entries: MenuEntry[] = inArc
    ? [
        action('mindMap-arcRename', 'mindMap.arc.rename', open(true)),
        action('mindMap-arcRemove', 'mindMap.arc.remove', () => {
          model.run({ kind: 'removeMindMapArc', elementId: only as ElementId }); // узел доски
        }),
      ]
    : [action('mindMap-arc', 'mindMap.arc.create', open(false))];
  return [...entries, { kind: 'separator', id: 'mindMap-arc-end' }];
}
