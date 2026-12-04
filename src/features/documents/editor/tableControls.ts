import { t } from '../../../i18n';
import type { CellPosition, TableAction } from './tableEdits';

const groups = [
  ['rowBefore', 'rowAfter', 'rowUp', 'rowDown', 'removeRow'],
  ['columnBefore', 'columnAfter', 'columnLeft', 'columnRight', 'removeColumn'],
  ['alignLeft', 'alignCenter', 'alignRight'],
  ['sortAscending', 'sortDescending'],
] as const;

function button(action: TableAction | 'actions', glyph: string, run: () => void) {
  const label = t(`documents.table.${action}`);
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = glyph;
  element.setAttribute('aria-label', label);
  element.title = label;
  element.addEventListener('click', run);
  return element;
}

export function openTableMenu(frame: HTMLElement, x: number, y: number): void {
  const menu = frame.querySelector<HTMLElement>('.document-table-menu');
  if (menu === null) return;
  if (!menu.matches(':popover-open')) menu.showPopover();
  menu.style.left = `${String(Math.max(0, Math.min(x, window.innerWidth - menu.offsetWidth - 8)))}px`;
  menu.style.top = `${String(Math.max(0, Math.min(y, window.innerHeight - menu.offsetHeight - 8)))}px`;
  menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
}

export function appendTableControls(frame: HTMLElement, run: (action: TableAction) => void): void {
  const bar = document.createElement('div');
  bar.className = 'cm-md-table-controls';
  const menu = document.createElement('div');
  menu.className = 'document-table-menu';
  menu.popover = 'auto';
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', t('documents.table.actions'));
  for (const actions of groups) {
    const group = document.createElement('div');
    for (const action of actions) {
      const item = button(action, t(`documents.table.${action}`), () => {
        menu.hidePopover();
        run(action);
      });
      item.dataset.action = action;
      group.append(item);
    }
    menu.append(group);
  }
  const row = button('addRow', '+', () => {
    run('addRow');
  });
  row.className = 'document-table-add-row';
  const column = button('addColumn', t('documents.table.addColumn'), () => {
    run('addColumn');
  });
  const more = button('actions', '⋯', () => {
    const box = more.getBoundingClientRect();
    openTableMenu(frame, box.left, box.bottom);
  });
  bar.append(row, column, more);
  frame.append(bar, menu);
}

export function updateTableControls(
  frame: HTMLElement,
  position: CellPosition,
  height: number,
  width: number,
): void {
  const blocked: Readonly<Record<string, boolean>> = {
    rowUp: position.row <= 1,
    rowDown: position.row === 0 || position.row >= height - 1,
    removeRow: position.row === 0,
    columnLeft: position.column === 0,
    columnRight: position.column >= width - 1,
    removeColumn: width <= 1,
  };
  for (const item of frame.querySelectorAll<HTMLButtonElement>('[data-action]')) {
    item.disabled = blocked[item.dataset.action ?? ''] ?? false;
  }
}
