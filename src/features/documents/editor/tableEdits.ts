import { blockTable, escapeTableCell, type TableCell } from '../../../core';

export interface CellPosition {
  readonly row: number;
  readonly column: number;
}

export type TableAction =
  | 'addRow'
  | 'addColumn'
  | 'removeRow'
  | 'removeColumn'
  | 'rowUp'
  | 'rowDown'
  | 'columnLeft'
  | 'columnRight'
  | 'rowBefore'
  | 'rowAfter'
  | 'columnBefore'
  | 'columnAfter'
  | 'alignLeft'
  | 'alignCenter'
  | 'alignRight'
  | 'sortAscending'
  | 'sortDescending';

/** TSV из электронных таблиц, включая поля с кавычками и переводами строки. */
export function clipboardTable(input: string): readonly (readonly string[])[] | null {
  const source = input.replace(/\r\n?/g, '\n');
  if (!/[\t\n]/.test(source)) return null;
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source.charAt(index);
    if (char === '"' && quoted) {
      if (source[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = false;
      }
    } else if (char === '"' && value === '') {
      quoted = true;
    } else if (!quoted && (char === '\t' || char === '\n')) {
      row.push(value);
      value = '';
      if (char === '\n') {
        rows.push(row);
        row = [];
      }
    } else {
      value += char;
    }
  }
  if (row.length > 0 || value !== '' || !source.endsWith('\n')) rows.push([...row, value]);
  return rows.length > 1 || (rows[0]?.length ?? 0) > 1 ? rows : null;
}

interface TableModel {
  readonly rows: string[][];
  readonly delimiter: string[];
  readonly marker: string;
  columns: number;
}

export function tableAlignment(source: string): readonly string[] {
  return (source.split('\n', 2)[1] ?? '')
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((value) => value.trim());
}

function model(source: string): TableModel | null {
  const table = blockTable(source, { from: 0, to: source.length });
  if (table === null) return null;
  const raw = (cell: TableCell) => source.slice(cell.from, cell.to);
  const columns = table.header.length;
  const delimiter = tableAlignment(source);
  return {
    columns,
    marker: /\n\^[A-Za-z0-9-]{1,64}[ \t]*$/.exec(source)?.[0] ?? '',
    rows: [table.header, ...table.rows].map((row) => [
      ...row.map(raw),
      ...Array<string>(Math.max(0, columns - row.length)).fill(''),
    ]),
    delimiter: Array.from({ length: columns }, (_, index) => delimiter[index] ?? '---'),
  };
}

function serialize(table: TableModel): string {
  const [header = [], ...body] = table.rows;
  return (
    [header, table.delimiter, ...body].map((row) => `| ${row.join(' | ')} |`).join('\n') +
    table.marker
  );
}

function growColumns(table: TableModel, width: number): void {
  const count = width - table.columns;
  if (count <= 0) return;
  for (const row of table.rows) row.splice(table.columns, 0, ...Array<string>(count).fill(''));
  table.delimiter.push(...Array<string>(count).fill('---'));
  table.columns = width;
}

function growRows(table: TableModel, height: number): void {
  while (table.rows.length < height) table.rows.push(Array<string>(table.columns).fill(''));
}

function swap(items: (string | string[])[], from: number, to: number): void {
  const a = items[from];
  const b = items[to];
  if (a === undefined || b === undefined) return;
  items[from] = b;
  items[to] = a;
}

export interface TableEdit {
  readonly text: string;
  readonly focus: CellPosition;
}

function adjustTable(
  table: TableModel,
  action: TableAction,
  position: CellPosition,
): CellPosition | null {
  let { row, column } = position;
  switch (action) {
    case 'rowBefore':
    case 'rowAfter':
      row = Math.max(1, row + (action === 'rowAfter' ? 1 : 0));
      table.rows.splice(row, 0, Array<string>(table.columns).fill(''));
      break;
    case 'columnBefore':
    case 'columnAfter':
      column += action === 'columnAfter' ? 1 : 0;
      for (const values of table.rows) values.splice(column, 0, '');
      table.delimiter.splice(column, 0, '---');
      break;
    case 'alignLeft':
    case 'alignCenter':
    case 'alignRight':
      table.delimiter[column] =
        action === 'alignLeft' ? ':---' : action === 'alignCenter' ? ':---:' : '---:';
      break;
    case 'sortAscending':
    case 'sortDescending': {
      const current = table.rows[row];
      const direction = action === 'sortAscending' ? 1 : -1;
      const body = table.rows.slice(1).sort(
        (a, b) =>
          direction *
          (a[column] ?? '').localeCompare(b[column] ?? '', undefined, {
            numeric: true,
            sensitivity: 'base',
          }),
      );
      table.rows.splice(1, body.length, ...body);
      row = current === undefined ? 0 : Math.max(0, table.rows.indexOf(current));
      break;
    }
    default:
      return reshapeTable(table, action, position);
  }
  return { row, column };
}

function reshapeTable(
  table: TableModel,
  action: TableAction,
  position: CellPosition,
): CellPosition | null {
  let { row, column } = position;
  switch (action) {
    case 'addRow':
      growRows(table, table.rows.length + 1);
      row = table.rows.length - 1;
      column = 0;
      break;
    case 'addColumn':
      growColumns(table, table.columns + 1);
      column = table.columns - 1;
      break;
    case 'removeRow':
      if (row < 1 || row >= table.rows.length) return null;
      table.rows.splice(row, 1);
      row = Math.min(row, table.rows.length - 1);
      break;
    case 'removeColumn':
      if (table.columns < 2) return null;
      for (const values of [...table.rows, table.delimiter]) values.splice(column, 1);
      column = Math.min(column, table.columns - 2);
      break;
    case 'rowUp':
    case 'rowDown': {
      const next = row + (action === 'rowUp' ? -1 : 1);
      if (row < 1 || next < 1 || next >= table.rows.length) return null;
      swap(table.rows, row, next);
      row = next;
      break;
    }
    case 'columnLeft':
    case 'columnRight': {
      const next = column + (action === 'columnLeft' ? -1 : 1);
      if (next < 0 || next >= table.columns) return null;
      for (const values of [...table.rows, table.delimiter]) swap(values, column, next);
      column = next;
      break;
    }
  }
  return { row, column };
}

export function editTable(
  source: string,
  action: TableAction,
  position: CellPosition,
): TableEdit | null {
  const table = model(source);
  if (table === null) return null;
  const focus = adjustTable(table, action, position);
  return focus === null ? null : { text: serialize(table), focus };
}

export function pasteTable(
  source: string,
  grid: readonly (readonly string[])[],
  focus: CellPosition,
): TableEdit | null {
  const table = model(source);
  if (table === null) return null;
  const width = grid.reduce((max, row) => Math.max(max, row.length), 0);
  growColumns(table, focus.column + width);
  growRows(table, focus.row + grid.length);
  grid.forEach((row, index) => {
    table.rows[focus.row + index]?.splice(focus.column, row.length, ...row.map(escapeTableCell));
  });
  return { text: serialize(table), focus };
}
