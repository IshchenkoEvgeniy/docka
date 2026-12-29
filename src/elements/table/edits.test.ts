import { describe, expect, it } from 'vitest';
import {
  appendRow,
  cellFromText,
  fillRange,
  insertColumn,
  insertRow,
  moveColumn,
  moveRow,
  pastedRange,
  type TableChanges,
} from './edits';
import { changeKind } from './columnKind';
import {
  TableDataSchema,
  cellText,
  columnsOf,
  optionsOf,
  rowsOf,
  type CellKind,
  type TableData,
} from './model';

const DATA: TableData = {
  columns: {
    name: { name: 'Имя', kind: 'text', order: 1 },
    price: { name: 'Цена', kind: 'number', order: 2 },
  },
  rows: {
    a: { order: 1, cells: { name: 'Меч', price: 10 } },
    b: { order: 2, cells: { name: 'Щит', price: 20 } },
    c: { order: 3, cells: { name: 'Лук', price: 5 } },
  },
  sort: null,
};
function ids() {
  let next = 0;
  return () => `new-${String((next += 1))}`;
}
function merged(base: unknown, changes: unknown): unknown {
  if (typeof base !== 'object' || base === null) return changes;
  if (typeof changes !== 'object' || changes === null) return changes;
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(changes)) result[key] = merged(result[key], value);
  return result;
}
/** Как команда updateElement: вложенные объекты сливаются по полям. */
const apply = (changes: TableChanges | null, data = DATA) =>
  TableDataSchema.parse(merged(data, changes ?? {}));
const rowIds = (data: TableData) => rowsOf(data).map((row) => row.id);
const columnIds = (data: TableData) => columnsOf(data).map((column) => column.id);

describe('правки таблицы', () => {
  it('строка вставляется выше и ниже выбранной, не трогая остальные', () => {
    expect(rowIds(apply(insertRow(DATA, 'b', 0, ids())))).toEqual(['a', 'new-1', 'b', 'c']);
    expect(rowIds(apply(insertRow(DATA, 'b', 1, ids())))).toEqual(['a', 'b', 'new-1', 'c']);
    expect(rowIds(apply(insertRow(DATA, 'a', 0, ids())))).toEqual(['new-1', 'a', 'b', 'c']);
    expect(rowIds(apply(appendRow(DATA, 'z')))).toEqual(['a', 'b', 'c', 'z']);
    expect(insertRow(DATA, 'нет', 0, ids())).toBeNull();
  });

  it('строки и столбцы переставляются на шаг; у края — ничего', () => {
    expect(rowIds(apply(moveRow(DATA, 'a', 1)))).toEqual(['b', 'a', 'c']);
    expect(rowIds(apply(moveRow(DATA, 'c', -1)))).toEqual(['a', 'c', 'b']);
    expect(moveRow(DATA, 'a', -1)).toBeNull();
    expect(moveRow(DATA, 'c', 1)).toBeNull();
    expect(columnIds(apply(moveColumn(DATA, 'price', -1)))).toEqual(['price', 'name']);
    expect(columnIds(apply(insertColumn(DATA, 'price', 0, ids())))).toEqual([
      'name',
      'new-1',
      'price',
    ]);
  });

  it('диапазон из Excel ложится от ячейки, недостающее добавляется', () => {
    const lines = pastedRange('Копьё\t7,5\tредкое\r\nНож\t2\t\r\n');
    if (lines === null) throw new Error('не диапазон');
    const data = apply(fillRange(DATA, { rowId: 'c', columnId: 'name' }, lines, ids()));
    expect(columnsOf(data)).toHaveLength(3);
    const third = columnIds(data)[2] ?? '';
    expect(rowsOf(data).map((row) => [row.cells.name, row.cells.price])).toEqual([
      ['Меч', 10],
      ['Щит', 20],
      ['Копьё', 7.5],
      ['Нож', 2],
    ]);
    expect(rowsOf(data)[2]?.cells[third]).toBe('редкое');
  });

  it('в отсортированную таблицу диапазон ложится в показанном порядке', () => {
    const sorted = { ...DATA, sort: { column: 'price', descending: false } };
    const changes = fillRange(sorted, { rowId: 'c', columnId: 'name' }, [['1'], ['2']], ids());
    expect(changes).toEqual({
      rows: { c: { cells: { name: '1' } }, a: { cells: { name: '2' } } },
    });
  });

  it('одна ячейка — обычный текст, а не диапазон', () => {
    expect(pastedRange('Меч\r\n')).toBeNull();
    expect(pastedRange('просто текст')).toBeNull();
  });

  it('текст превращается в значение по виду столбца', () => {
    const column = (kind: 'text' | 'number' | 'checkbox' | 'select') => ({
      id: 'x',
      name: '',
      order: 1,
      kind,
      options: { done: { name: 'Готово', order: 1 } },
    });
    expect(cellFromText(column('number'), '1 200,5')).toBe(1200.5);
    expect(cellFromText(column('number'), 'много')).toBe('много');
    expect(cellFromText(column('checkbox'), 'Да')).toBe(true);
    expect(cellFromText(column('select'), 'Готово')).toBe('done');
    expect(cellFromText(column('select'), 'Нет такого')).toBeNull();
    expect(cellFromText(column('text'), '  ')).toBeNull();
  });

  it('смена вида столбца сохраняет значения туда и обратно', () => {
    const column = (data: TableData) => {
      const found = columnsOf(data)[0];
      if (found === undefined) throw new Error('нет столбца');
      return found;
    };
    const values = (data: TableData) =>
      rowsOf(data).map((row) => cellText(column(data), row.cells.name));
    const turn = (data: TableData, kind: CellKind) =>
      apply(changeKind(data, column(data), kind, ids()), data);
    const list = turn(DATA, 'select');
    expect(optionsOf(column(list)).map((option) => option.name)).toEqual(['Меч', 'Щит', 'Лук']);
    expect(values(list)).toEqual(['Меч', 'Щит', 'Лук']);
    expect(values(turn(list, 'text'))).toEqual(['Меч', 'Щит', 'Лук']);
    expect(values(turn(turn(DATA, 'checkbox'), 'text'))).toEqual(['Меч', 'Щит', 'Лук']);
  });

  it('незнакомое значение, вставленное в столбец-список, становится вариантом', () => {
    const list = apply({ columns: { name: { kind: 'select', options: {} } } });
    const start = { rowId: 'a', columnId: 'name' };
    const data = apply(fillRange(list, start, [['Топор'], ['Топор'], ['Нож']], ids()), list);
    const [column] = columnsOf(data);
    if (column === undefined) throw new Error('нет столбца');
    expect(rowsOf(data).map((row) => cellText(column, row.cells.name))).toEqual([
      'Топор',
      'Топор',
      'Нож',
    ]);
  });

  it('старая таблица без ширины столбцов читается, ширина необязательна', () => {
    expect(TableDataSchema.safeParse(DATA).success).toBe(true);
    const wide = apply({ columns: { name: { width: 220 } } });
    expect(columnsOf(wide)[0]?.width).toBe(220);
    expect(
      TableDataSchema.safeParse(merged(DATA, { columns: { name: { width: 5 } } })).success,
    ).toBe(false);
  });
});
