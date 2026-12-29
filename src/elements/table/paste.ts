import type { Cell, CellKind, TableData } from './model';
import { CELL_TEXT_LIMIT, COLUMN_NAME_LIMIT, numberFromText } from './model';
import { splitTsv } from './tsv';

export const MAX_ROWS = 500;
export const MAX_COLUMNS = 50;

/**
 * Похоже ли на таблицу: ячеек во всех строках поровну или хотя бы половина строк — с табуляцией
 * между значениями. Код с отступами (первый столбец пуст) — обычный текст.
 */
function looksLikeTable(lines: readonly (readonly string[])[]): boolean {
  if (lines.every((line) => (line[0] ?? '').trim() === '')) return false;
  const width = lines[0]?.length ?? 0;
  if (width > 1 && lines.every((line) => line.length === width)) return true;
  const rich = lines.filter((line) => line.filter((cell) => cell.trim() !== '').length > 1);
  return rich.length * 2 >= lines.length;
}

/**
 * Таблица из вставленного текста; null — это не таблица (нет табуляций).
 * Первая строка — названия столбцов; столбец, где все значения — числа, становится числовым.
 */
export function tableFromText(text: string, newId: () => string): TableData | null {
  if (!text.includes('\t')) return null;
  const lines = splitTsv(text).slice(0, MAX_ROWS + 1);
  if (!looksLikeTable(lines)) return null;
  const width = Math.min(MAX_COLUMNS, Math.max(...lines.map((line) => line.length)));
  if (lines.length < 1 || width < 2) return null;
  const [header = [], ...body] = lines;
  const columnIds = Array.from({ length: width }, () => newId());
  const numeric = columnIds.map((_, index) => {
    const values = body.map((line) => line[index]?.trim() ?? '').filter((value) => value !== '');
    return values.length > 0 && values.every((value) => numberFromText(value) !== null);
  });
  const columns: TableData['columns'] = Object.fromEntries(
    columnIds.map((id, index) => {
      const kind: CellKind = numeric[index] === true ? 'number' : 'text';
      return [
        id,
        { name: (header[index]?.trim() ?? '').slice(0, COLUMN_NAME_LIMIT), kind, order: index + 1 },
      ];
    }),
  );
  const rows = Object.fromEntries(
    body.map((line, rowIndex) => [
      newId(),
      {
        order: rowIndex + 1,
        cells: Object.fromEntries(
          columnIds.map((id, index): [string, Cell] => {
            const raw = line[index]?.trim() ?? '';
            return [
              id,
              numeric[index] === true && raw !== ''
                ? numberFromText(raw)
                : raw.slice(0, CELL_TEXT_LIMIT),
            ];
          }),
        ),
      },
    ]),
  );
  return { columns, rows, sort: null };
}
