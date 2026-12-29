import {
  branchOf,
  siblingsOf,
  type BoardElement,
  type ElementId,
  type MindMapDirection,
  type MindMapNode,
} from '../../core';
import { t, type TranslationKey } from '../../i18n';
import type { MenuEntry } from '../../ui';
import { mark } from './connectionMenu';
import { action } from './menuAction';
import {
  addMindMapBranch,
  canJoinMindMap,
  colorMindMapBranch,
  detachMindMapNode,
  mindMapNode,
  moveMindMapSibling,
} from './mindMapActions';
import type { BoardModel } from './model';
import { toggleMindMapFocus } from './mindMapOutline';

const DIRECTIONS: readonly (readonly [MindMapDirection, TranslationKey])[] = [
  ['right', 'mindMap.directionRight'],
  ['both', 'mindMap.directionBoth'],
  ['down', 'mindMap.directionDown'],
];

function rootEntries(model: BoardModel, id: ElementId, direction: MindMapDirection): MenuEntry[] {
  return [
    ...DIRECTIONS.map(([value, label]): MenuEntry => ({
      kind: 'action',
      id: `mindMap-${value}`,
      label: mark(direction === value, t(label)),
      onSelect: () => {
        model.run({ kind: 'setMindMapDirection', rootId: id, direction: value });
      },
    })),
    action('mindMap-dissolve', 'mindMap.dissolve', () => {
      model.run({ kind: 'dissolveMindMap', rootId: id });
    }),
  ];
}

function branchEntries(model: BoardModel, id: ElementId, offset: boolean, leaf: boolean) {
  return [
    ...(offset
      ? [
          action('mindMap-reset', 'mindMap.resetOffset', () => {
            model.run({ kind: 'setMindMapOffset', elementId: id, offset: null });
          }),
        ]
      : []),
    action(
      leaf ? 'mindMap-remove' : 'mindMap-detach',
      leaf ? 'mindMap.remove' : 'mindMap.detach',
      () => {
        detachMindMapNode(model, id);
      },
    ),
  ];
}

/** «Поднять» и «Опустить» среди соседних веток; у корня и единственной ветки — нет. */
function orderEntries(model: BoardModel, node: MindMapNode): MenuEntry[] {
  const siblings = siblingsOf(model.mindMaps.getSnapshot().forest, node.id);
  if (siblings.length < 2) return [];
  const index = siblings.indexOf(node.id);
  const move = (step: -1 | 1) => () => {
    moveMindMapSibling(model, node.id, step);
  };
  return [
    action('mindMap-up', 'mindMap.moveUp', move(-1), {
      disabled: index === 0,
      hotkey: 'mindMapMoveUp',
    }),
    action('mindMap-down', 'mindMap.moveDown', move(1), {
      disabled: index === siblings.length - 1,
      hotkey: 'mindMapMoveDown',
    }),
  ];
}

/** Свернуть все вложенные ветки или развернуть всю ветку — если это что-то изменит. */
function branchCollapseEntries(model: BoardModel, node: MindMapNode): MenuEntry[] {
  const { forest } = model.mindMaps.getSnapshot();
  const branch = branchOf(forest, node.id).map((id) => forest.nodes.get(id));
  const nested = branch.filter(
    (item) => item !== undefined && item.id !== node.id && item.children.length > 0,
  );
  const set = (collapsed: boolean) => () => {
    model.run({ kind: 'setMindMapBranchCollapsed', elementId: node.id as ElementId, collapsed }); // узел доски
  };
  return [
    ...(nested.some((item) => item?.link.collapsed === false)
      ? [action('mindMap-collapseAll', 'mindMap.collapseNested', set(true))]
      : []),
    ...(branch.some((item) => item?.link.collapsed === true)
      ? [action('mindMap-expandAll', 'mindMap.expandAll', set(false))]
      : []),
  ];
}

/** Для работы с сюжетом: структура списком и фокус на одной линии. */
function storyEntries(model: BoardModel, id: string): MenuEntry[] {
  const focused = model.settings.getState().mindMapFocus === id;
  return [
    action('mindMap-outline', 'mindMap.outline.open', () => {
      model.settings.setState({ mindMapOutline: id });
    }),
    action('mindMap-focus', focused ? 'mindMap.focus.exit' : 'mindMap.focus.enter', () => {
      toggleMindMapFocus(model, id);
    }),
  ];
}

/** Меню линии ветви: карточка остаётся, пропадает только связь с родителем. */
export function mindMapLineEntries(model: BoardModel, childId: string): MenuEntry[] {
  if ((mindMapNode(model, childId)?.parentId ?? null) === null) return [];
  return [
    action(
      'mindMap-removeLine',
      'mindMap.removeLine',
      () => {
        detachMindMapNode(model, childId);
      },
      { danger: true, hotkey: 'delete' },
    ),
  ];
}

/** Пункты майнд-карты для одной карточки: начать карту или управлять узлом. */
export function mindMapEntries(model: BoardModel, element: BoardElement): MenuEntry[] {
  const node = mindMapNode(model, element.id);
  const heading: MenuEntry = { kind: 'heading', id: 'mindMap', label: t('mindMap.heading') };
  const end: MenuEntry = { kind: 'separator', id: 'mindMap-end' };
  if (node === null) {
    if (!canJoinMindMap(element) || element.parentId !== null) return [];
    const makeRoot = action('mindMap-root', 'mindMap.makeRoot', () => {
      model.run({ kind: 'makeMindMapRoot', elementId: element.id });
    });
    return [heading, makeRoot, end];
  }
  const leaf = node.children.length === 0;
  const add = (relation: 'child' | 'sibling') => () => {
    addMindMapBranch(model, element.id, relation);
  };
  const collapse = action(
    'mindMap-collapse',
    node.link.collapsed ? 'mindMap.expand' : 'mindMap.collapse',
    () => {
      model.run({
        kind: 'setMindMapCollapsed',
        elementId: element.id,
        collapsed: !node.link.collapsed,
      });
    },
  );
  return [
    heading,
    action('mindMap-child', 'mindMap.addChild', add('child'), { hotkey: 'mindMapChild' }),
    action('mindMap-sibling', 'mindMap.addSibling', add('sibling'), { hotkey: 'editText' }),
    ...orderEntries(model, node),
    ...(leaf ? [] : [collapse, ...branchCollapseEntries(model, node)]),
    ...(leaf
      ? []
      : [
          action('mindMap-color', 'mindMap.colorBranch', () => {
            colorMindMapBranch(model, element.id);
          }),
        ]),
    ...storyEntries(model, node.id),
    ...(node.parentId === null
      ? rootEntries(model, element.id, node.link.direction ?? 'right')
      : branchEntries(model, element.id, node.link.offset !== null, leaf)),
    end,
  ];
}
