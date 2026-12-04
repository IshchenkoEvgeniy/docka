import { describe, expect, it } from 'vitest';
import { blockTable } from '../../../core';
import { clipboardTable, editTable, pasteTable } from './tableEdits';

const source = '| Name | Role |\n| :--- | ---: |\n| **Mira** | watch \\| night |\n^table01';
const cell = { row: 1, column: 0 };

describe('операции с таблицей', () => {
  it('вставляет столбец рядом с выбранным, выравнивает и сортирует строки', () => {
    const before = '| Имя | Цена |\n| --- | ---: |\n| Щит | 10 |\n| Меч | 2 |';
    const sorted = editTable(before, 'sortAscending', { row: 1, column: 1 });
    expect(sorted?.text).toContain('| Меч | 2 |\n| Щит | 10 |');
    const inserted = editTable(sorted?.text ?? '', 'columnBefore', { row: 1, column: 1 });
    const aligned = editTable(inserted?.text ?? '', 'alignCenter', { row: 1, column: 1 });
    expect(aligned?.text).toContain('| --- | :---: | ---: |');
  });
  it('перемещает выравнивание и не переписывает Markdown в полях', () => {
    const moved = editTable(source, 'columnRight', cell);
    expect(moved).toEqual({
      text: '| Role | Name |\n| ---: | :--- |\n| watch \\| night | **Mira** |\n^table01',
      focus: { row: 1, column: 1 },
    });
  });

  it('читает кавычки и переводы строк из буфера и расширяет таблицу с выбранной ячейки', () => {
    const tsv = clipboardTable('"Меч\tстальной"\tРоль\r\n"Щит\r\nтяжёлый"\t"редкий ""тип"""\r\n');
    expect(tsv).toEqual([
      ['Меч\tстальной', 'Роль'],
      ['Щит\nтяжёлый', 'редкий "тип"'],
    ]);
    const edit = pasteTable(source, tsv ?? [], { row: 1, column: 1 });
    const text = edit?.text ?? '';
    const parsed = blockTable(text, { from: 0, to: text.length });
    expect(parsed?.header).toHaveLength(3);
    expect(parsed?.rows[0]?.[0]?.text).toBe('**Mira**');
    expect(parsed?.rows[1]?.[1]?.text).toBe('Щит тяжёлый');
    expect(text).toMatch(/\^table01$/);
  });
});
