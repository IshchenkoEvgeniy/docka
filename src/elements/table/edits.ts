import {
  CELL_TEXT_LIMIT,
  columnsOf,
  numberFromText,
  optionsOf,
  rowsOf,
  type Cell,
  type Column,
  type TableData,
} from './model';
import { createOptionPicker } from './options';
import { MAX_COLUMNS, MAX_ROWS } from './paste';
import { splitTsv } from './tsv';

/** Правки таблицы: каждая функция возвращает изменения data одной командой (один шаг отмены). */
export type TableChanges = Readonly<Record<string, unknown>>;
type NewId = () => string;
interface Ordered {
  readonly id: string;
  readonly order: number;
}

/** Между соседями порядок — дробный: остальные строки и столбцы не переписываются. */
function orderBetween(before: Ordered | undefined, after: Ordered | undefined): number {
  if (before === undefined) return after === undefined ? 1 : after.order - 1;
  return after === undefined ? before.order + 1 : (before.order + after.order) / 2;
}

/** Порядок для места рядом с anchor; null — такого соседа нет. */
function orderBeside(items: readonly Ordered[], anchor: string, side: 0 | 1): number | null {
  const index = items.findIndex((item) => item.id === anchor);
  if (index === -1) return null;
  return orderBetween(items[index + side - 1], items[index + side]);
}

/** Порядок после перестановки на шаг; null — двигать некуда. */
function orderAfterMove(items: readonly Ordered[], id: string, step: -1 | 1): number | null {
  const index = items.findIndex((item) => item.id === id);
  const neighbor = items[index + step];
  if (index === -1 || neighbor === undefined) return null;
  return step === 1
    ? orderBetween(neighbor, items[index + 2])
    : orderBetween(items[index - 2], neighbor);
}

/** Строки в ручном порядке: сортировка меняет только показ. */
const manualRows = (data: TableData) => rowsOf({ ...data, sort: null });

export function insertRow(
  data: TableData,
  anchor: string,
  side: 0 | 1,
  newId: NewId,
): TableChanges | null {
  const order = orderBeside(manualRows(data), anchor, side);
  return order === null ? null : { rows: { [newId()]: { order, cells: {} } } };
}

export function appendRow(data: TableData, rowId: string): TableChanges {
  return {
    rows: { [rowId]: { order: orderBetween(manualRows(data).at(-1), undefined), cells: {} } },
  };
}

export function moveRow(data: TableData, id: string, step: -1 | 1): TableChanges | null {
  const order = orderAfterMove(manualRows(data), id, step);
  return order === null ? null : { rows: { [id]: { order } } };
}

const newColumn = (order: number) => ({ name: '', kind: 'text', order });

export function insertColumn(
  data: TableData,
  anchor: string,
  side: 0 | 1,
  newId: NewId,
): TableChanges | null {
  const order = orderBeside(columnsOf(data), anchor, side);
  return order === null ? null : { columns: { [newId()]: newColumn(order) } };
}

export function appendColumn(data: TableData, newId: NewId): TableChanges {
  const order = orderBetween(columnsOf(data).at(-1), undefined);
  return { columns: { [newId()]: newColumn(order) } };
}

export function moveColumn(data: TableData, id: string, step: -1 | 1): TableChanges | null {
  const order = orderAfterMove(columnsOf(data), id, step);
  return order === null ? null : { columns: { [id]: { order } } };
}

const CHECKED = new Set(['✓', 'true', '1', 'x', 'да', 'истина']);

/** Значение ячейки из введённого или вставленного текста — по виду столбца. */
export function cellFromText(column: Column, text: string): Cell {
  const trimmed = text.trim();
  if (column.kind === 'checkbox') return CHECKED.has(trimmed.toLowerCase());
  if (trimmed === '') return null;
  const kept = text.slice(0, CELL_TEXT_LIMIT);
  if (column.kind === 'number') return numberFromText(trimmed) ?? kept;
  if (column.kind === 'select')
    return optionsOf(column).find((option) => option.name === trimmed)?.id ?? null;
  return kept;
}

/** Вставка в ячейку — это диапазон (табуляции или несколько строк)? null — обычный текст. */
export function pastedRange(text: string): string[][] | null {
  const lines = splitTsv(text);
  return lines.length > 1 || (lines[0]?.length ?? 0) > 1 ? lines : null;
}

/**
 * Диапазон из Excel кладётся от ячейки вправо и вниз; недостающие строки и столбцы
 * добавляются. Предел — как у таблицы, вставленной на доску.
 */
export function fillRange(
  data: TableData,
  start: { readonly rowId: string; readonly columnId: string },
  lines: readonly (readonly string[])[],
  newId: NewId,
): TableChanges {
  const columns: Column[] = columnsOf(data);
  const rows: Ordered[] = rowsOf(data);
  const top = rows.findIndex((row) => row.id === start.rowId);
  const left = columns.findIndex((column) => column.id === start.columnId);
  if (top === -1 || left === -1) return {};
  const width = Math.max(...lines.map((line) => line.length));
  const addedColumns: Record<string, unknown> = {};
  while (columns.length < Math.min(MAX_COLUMNS, left + width)) {
    const column = { ...newColumn(orderBetween(columns.at(-1), undefined)), kind: 'text' as const };
    const id = newId();
    addedColumns[id] = column;
    columns.push({ ...column, id });
  }
  let last = manualRows(data).at(-1)?.order ?? 0;
  const changedRows: Record<string, unknown> = {};
  const picker = createOptionPicker(newId);
  lines.slice(0, MAX_ROWS - top).forEach((line, index) => {
    const existing = rows[top + index];
    const cells = Object.fromEntries(
      line.flatMap((text, offset): [string, Cell][] => {
        const column = columns[left + offset];
        return column === undefined
          ? []
          : [
              [
                column.id,
                column.kind === 'select' ? picker.pick(column, text) : cellFromText(column, text),
              ],
            ];
      }),
    );
    if (existing === undefined) changedRows[newId()] = { order: (last += 1), cells };
    else changedRows[existing.id] = { cells };
  });
  const columnChanges = { ...addedColumns, ...picker.changes() };
  return {
    rows: changedRows,
    ...(Object.keys(columnChanges).length === 0 ? {} : { columns: columnChanges }),
  };
}
