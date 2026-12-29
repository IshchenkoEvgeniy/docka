import { cellFromText, type TableChanges } from './edits';
import { cellText, rowsOf, type Cell, type CellKind, type Column, type TableData } from './model';
import { createOptionPicker } from './options';

/** Что видно в ячейке. Под галочкой мог остаться прежний текст: он возвращается. */
function visibleText(column: Column, cell: Cell | undefined): string {
  if (column.kind === 'checkbox' && typeof cell === 'string') return cell;
  return cellText(column, cell);
}

/** Смена вида столбца вместе со значениями: иначе в ячейках показались бы id вариантов. */
export function changeKind(
  data: TableData,
  column: Column,
  kind: CellKind,
  newId: () => string,
): TableChanges | null {
  if (kind === column.kind) return null;
  const target: Column = { ...column, kind };
  const picker = createOptionPicker(newId);
  const convert = (cell: Cell | undefined): Cell => {
    const text = visibleText(column, cell);
    if (kind === 'select') return picker.pick(target, text);
    const value = cellFromText(target, text);
    // Текст, который не означает «да» или «нет», сохраняется под галочкой до обратной смены вида.
    return kind === 'checkbox' && value === false ? text : value;
  };
  const rows = Object.fromEntries(
    rowsOf(data)
      .filter((row) => (row.cells[column.id] ?? null) !== null)
      .map((row) => [row.id, { cells: { [column.id]: convert(row.cells[column.id]) } }]),
  );
  const added = picker.changes()[column.id];
  const options = kind === 'select' && column.options === undefined ? { options: {} } : {};
  return {
    columns: { [column.id]: { kind, ...options, ...(typeof added === 'object' ? added : {}) } },
    ...(Object.keys(rows).length === 0 ? {} : { rows }),
  };
}
