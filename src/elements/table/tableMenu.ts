import { t, type TranslationKey } from '../../i18n';
import type { MenuEntry } from '../../ui';
import { newLocalId } from '../localId';
import { insertColumn, insertRow, moveColumn, moveRow, type TableChanges } from './edits';
import { changeKind } from './columnKind';
import { CELL_KINDS, columnsOf, type Column, type TableData } from './model';

/** Меню строки и столбца таблицы: всё, что доступно перетаскиванием, есть и здесь. */

type Update = (changes: TableChanges) => void;

/** Ширина столбца, мировые единицы холста. */
export const MIN_COLUMN_WIDTH = 40;
export const MAX_COLUMN_WIDTH = 1000;
const WIDTH_STEP = 40;

export const clampWidth = (width: number): number =>
  Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, width)));

const mark = (on: boolean, label: string) => `${on ? '✓ ' : '   '}${label}`;
const separator = (id: string): MenuEntry => ({ kind: 'separator', id });

/** changes = null — действие недоступно (двигать некуда). */
function entry(
  update: Update,
  id: string,
  label: TranslationKey,
  changes: TableChanges | null,
  danger = false,
): MenuEntry {
  return {
    kind: 'action',
    id,
    label: t(label),
    disabled: changes === null,
    danger,
    onSelect: () => {
      if (changes !== null) update(changes);
    },
  };
}

export function rowMenu(data: TableData, rowId: string, update: Update): MenuEntry[] {
  // Пока таблица отсортирована, ручной порядок не виден: переставлять строки бессмысленно.
  const sorted = columnsOf(data).some((column) => column.id === data.sort?.column);
  return [
    entry(
      update,
      'before',
      'elements.table.rowBefore',
      sorted ? null : insertRow(data, rowId, 0, newLocalId),
    ),
    entry(
      update,
      'after',
      'elements.table.rowAfter',
      sorted ? null : insertRow(data, rowId, 1, newLocalId),
    ),
    entry(update, 'up', 'elements.table.rowUp', sorted ? null : moveRow(data, rowId, -1)),
    entry(update, 'down', 'elements.table.rowDown', sorted ? null : moveRow(data, rowId, 1)),
    separator('end'),
    entry(
      update,
      'remove',
      'elements.table.removeRow',
      { rows: { [rowId]: { removed: true } } },
      true,
    ),
  ];
}

function sortEntries(data: TableData, column: Column, update: Update): MenuEntry[] {
  const sort = data.sort?.column === column.id ? data.sort : null;
  const choice = (id: string, label: TranslationKey, descending: boolean): MenuEntry => {
    const on = sort?.descending === descending;
    return {
      kind: 'action',
      id,
      label: mark(on, t(label)),
      onSelect: () => {
        // Повторный выбор той же сортировки её снимает.
        update({ sort: on ? null : { column: column.id, descending } });
      },
    };
  };
  return [
    choice('ascending', 'elements.table.sortAscending', false),
    choice('descending', 'elements.table.sortDescending', true),
  ];
}

export function columnMenu(
  data: TableData,
  column: Column,
  width: number,
  update: Update,
): MenuEntry[] {
  const { id } = column;
  const patch = (changes: TableChanges) => ({ columns: { [id]: changes } });
  const columns = columnsOf(data);
  const only = columns.length === 1;
  // Последний столбец занимает остаток: своей ширины у него нет.
  const last = columns.at(-1)?.id === id;
  const widthBy = (step: number) => (last ? null : patch({ width: clampWidth(width + step) }));
  // Сортировка по удалённому столбцу не видна, но мешала бы переставлять строки.
  const removed = data.sort?.column === id ? { sort: null } : {};
  return [
    ...sortEntries(data, column, update),
    { kind: 'heading', id: 'kind', label: t('elements.table.kind') },
    ...CELL_KINDS.map((kind): MenuEntry => ({
      kind: 'action',
      id: `kind-${kind}`,
      label: mark(column.kind === kind, t(`elements.table.kinds.${kind}`)),
      onSelect: () => {
        const changes = changeKind(data, column, kind, newLocalId);
        if (changes !== null) update(changes);
      },
    })),
    separator('place'),
    entry(update, 'before', 'elements.table.columnBefore', insertColumn(data, id, 0, newLocalId)),
    entry(update, 'after', 'elements.table.columnAfter', insertColumn(data, id, 1, newLocalId)),
    entry(update, 'left', 'elements.table.columnLeft', moveColumn(data, id, -1)),
    entry(update, 'right', 'elements.table.columnRight', moveColumn(data, id, 1)),
    entry(update, 'wider', 'elements.table.wider', widthBy(WIDTH_STEP)),
    entry(update, 'narrower', 'elements.table.narrower', widthBy(-WIDTH_STEP)),
    separator('end'),
    entry(
      update,
      'remove',
      'elements.table.removeColumn',
      only ? null : { ...patch({ removed: true }), ...removed },
      true,
    ),
  ];
}
