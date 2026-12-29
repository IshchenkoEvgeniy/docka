import { describe, expect, it } from 'vitest';
import { definitionFor, draftFromPastedText } from '../registry';
import {
  TableDataSchema,
  columnSum,
  columnsOf,
  rowsOf,
  tableToText,
  type TableData,
} from './model';
import { optionChanges } from './options';
import { tableFromText } from './paste';
import { columnMenu } from './tableMenu';

function ids() {
  let next = 0;
  return () => `id-${String((next += 1)).padStart(4, '0')}`;
}

const EXCEL = 'Предмет\tЦена\tВес\r\nМеч\t1 200,5\t3\r\nЩит\t800\t\r\nЗелье\t50\tлёгкое\r\n';

describe('таблица', () => {
  it('из Excel: первая строка — названия, числовые столбцы узнаются', () => {
    const data = tableFromText(EXCEL, ids());
    if (data === null) throw new Error('не таблица');
    expect(TableDataSchema.safeParse(data).success).toBe(true);
    expect(columnsOf(data).map((column) => [column.name, column.kind])).toEqual([
      ['Предмет', 'text'],
      ['Цена', 'number'],
      ['Вес', 'text'],
    ]);
    const price = columnsOf(data)[1];
    if (price === undefined) throw new Error('нет столбца');
    expect(columnSum(data, price)).toBe(2050.5);
    expect(tableFromText('просто текст', ids())).toBeNull();
  });

  it('сортировка по столбцу, пустые — в конце; копия текстом с табуляциями', () => {
    const data = tableFromText(EXCEL, ids());
    if (data === null) throw new Error('не таблица');
    const [name, price] = columnsOf(data);
    if (name === undefined || price === undefined) throw new Error('нет столбцов');
    const sorted = (sort: TableData['sort']) =>
      rowsOf({ ...data, sort }).map((row) => row.cells[name.id]);
    expect(sorted({ column: price.id, descending: false })).toEqual(['Зелье', 'Щит', 'Меч']);
    expect(sorted({ column: price.id, descending: true })).toEqual(['Меч', 'Щит', 'Зелье']);
    expect(tableToText(data).split('\n')[1]).toBe('Меч\t1200.5\t3');
  });

  it('повторный выбор сортировки в меню столбца её снимает', () => {
    const data = tableFromText(EXCEL, ids());
    const column = data === null ? undefined : columnsOf(data)[0];
    if (data === null || column === undefined) throw new Error('нет столбца');
    const choose = (sort: TableData['sort']) => {
      const changes: unknown[] = [];
      const entries = columnMenu({ ...data, sort }, column, 100, (change) => changes.push(change));
      const entry = entries.find((item) => item.id === 'ascending');
      if (entry?.kind === 'action') entry.onSelect();
      return changes;
    };
    const ascending = { column: column.id, descending: false };
    expect(choose(null)).toEqual([{ sort: ascending }]);
    expect(choose(ascending)).toEqual([{ sort: null }]);
  });

  it('варианты списка правятся строкой через запятую', () => {
    const column = {
      id: 'col-00001',
      name: 'Статус',
      kind: 'select' as const,
      order: 1,
      options: {
        'opt-00001': { name: 'Готово', order: 1 },
        'opt-00002': { name: 'В работе', order: 2 },
      },
    };
    // Исправленное название — тот же вариант: ячейки с ним не пустеют.
    expect(optionChanges(column, 'Готово, В процессе', ids())).toEqual({
      'opt-00002': { name: 'В процессе' },
    });
    expect(optionChanges(column, 'Готово, В работе, Идея', ids())).toEqual({
      'id-0001': { name: 'Идея', order: 3 },
    });
    expect(optionChanges(column, 'В работе', ids())).toEqual({ 'opt-00001': { removed: true } });
    expect(optionChanges(column, 'В работе, Готово', ids())).toEqual({});
  });

  it('ведущие нули и длинные коды из Excel не портятся', () => {
    const data = tableFromText('Код\tТелефон\n007\t79991234567890123\n012\t1', ids());
    if (data === null) throw new Error('не таблица');
    const [first] = rowsOf(data);
    expect(Object.values(first?.cells ?? {})).toEqual(['007', '79991234567890123']);
  });

  it('ячейка с переводом строки остаётся одной ячейкой в обе стороны', () => {
    const data = tableFromText('Имя\tТекст\nМеч\t"Первая\nвторая ""строка"""\n', ids());
    if (data === null) throw new Error('не таблица');
    expect(Object.values(rowsOf(data)[0]?.cells ?? {})).toEqual(['Меч', 'Первая\nвторая "строка"']);
    const again = tableFromText(tableToText(data), ids());
    expect(again === null ? null : rowsOf(again).map((row) => Object.values(row.cells))).toEqual(
      rowsOf(data).map((row) => Object.values(row.cells)),
    );
  });

  it('длинный текст обрезается и не ломает таблицу; код с отступами — не таблица', () => {
    const long = 'я'.repeat(20_000);
    const data = tableFromText(`${long}\tБ\n${long}\tб`, ids());
    expect(TableDataSchema.safeParse(data).success).toBe(true);
    expect(tableFromText('\tif (a) {\n\t\tb();\n\t}', ids())).toBeNull();
    expect(tableFromText('if (a) {\n\tb();\n}', ids())).toBeNull();
  });

  it('удаление столбца снимает его сортировку', () => {
    const base = tableFromText(EXCEL, ids());
    const column = base === null ? undefined : columnsOf(base)[0];
    if (base === null || column === undefined) throw new Error('нет столбца');
    const data = { ...base, sort: { column: column.id, descending: false } };
    const changes: unknown[] = [];
    const entry = columnMenu(data, column, 100, (change) => changes.push(change)).at(-1);
    if (entry?.kind === 'action') entry.onSelect();
    expect(changes).toEqual([{ columns: { [column.id]: { removed: true } }, sort: null }]);
  });

  it('реестр отдаёт вставленный текст с табуляциями таблице', () => {
    expect(draftFromPastedText(EXCEL)?.type).toBe('table');
    expect(draftFromPastedText('Таверна')).toBeNull();
    expect(definitionFor('table').createData()).toMatchObject({ sort: null });
  });
});
