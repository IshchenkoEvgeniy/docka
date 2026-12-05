import type { BoardElement } from '../../core';
import { definitionFor } from '../../elements';
import { t } from '../../i18n';
import type { MenuEntry } from '../../ui';
import { openTarget } from './boardActions';
import { mark } from './connectionMenu';
import { action } from './menuAction';
import type { BoardModel } from './model';
import { sectionEntries } from './sectionMenu';

/** «Комментарий…» у типов, которые его поддерживают (картинка). */
function commentEntries(model: BoardModel, element: BoardElement): MenuEntry[] {
  const comment = definitionFor(element.type).comment;
  if (comment === null) return [];
  const label = comment.read(element) === '' ? 'board.menu.addComment' : 'board.menu.editComment';
  return [
    action('comment', label, () => {
      model.overlay.setState({ dialog: { kind: 'comment', elementId: element.id } });
    }),
  ];
}

/** «Открыть» для типов с окном (секция): то же, что двойной щелчок. */
function panelEntry(model: BoardModel, element: BoardElement): MenuEntry[] {
  if (definitionFor(element.type).activate !== 'panel') return [];
  return [
    action('openPanel', 'board.menu.openPanel', () => {
      model.overlay.setState({ panelId: element.id });
    }),
  ];
}

const OPEN_LABELS = {
  board: 'board.menu.openBoard',
  entity: 'entities.open',
  document: 'elements.document.openMenu',
} as const;

/** Пункты меню одного элемента от его типа и цели: «Открыть», смена вида, статус секции. */
export function elementTypeEntries(model: BoardModel, element: BoardElement): MenuEntry[] {
  const definition = definitionFor(element.type);
  const target = definition.target(element);
  const open: MenuEntry[] =
    target === null
      ? panelEntry(model, element)
      : [
          {
            kind: 'action',
            id: 'open',
            label: t(OPEN_LABELS[target.kind]),
            onSelect: () => {
              openTarget(model, element);
            },
          },
        ];
  const actions = definition.menuActions(element).map((action): MenuEntry => ({
    kind: 'action',
    id: action.id,
    label: mark(action.checked, action.label),
    onSelect: () => {
      model.run({
        kind: 'updateElement',
        elementId: element.id,
        changes: { data: action.changes },
      });
      model.markForMeasure([element.id]);
    },
  }));
  const entries = [...open, ...actions, ...commentEntries(model, element)];
  const end: MenuEntry = { kind: 'separator', id: 'type-end' };
  return [...(entries.length === 0 ? [] : [...entries, end]), ...sectionEntries(model, element)];
}
