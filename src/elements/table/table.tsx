import { useState } from 'react';
import { CONTROL_ATTRIBUTE } from '../../canvas';
import { formatNumber, t } from '../../i18n';
import { defineElement } from '../defineElement';
import { newLocalId } from '../localId';
import { useElementRuntime } from '../runtime';
import { useMeasuredHeight } from '../text';
import type { ElementViewProps } from '../types';
import { TableCell } from './Cells';
import { appendColumn, appendRow, fillRange, type TableChanges } from './edits';
import { HeaderCell } from './HeaderCell';
import { MenuButton } from './MenuButton';
import {
  TableDataSchema,
  columnSum,
  columnsOf,
  rowsOf,
  tableToMarkdown,
  tableToText,
  type Column,
  type TableData,
} from './model';
import { focusCell, type CellStep } from './navigation';
import { tableFromText } from './paste';
import { rowMenu } from './tableMenu';
import styles from './Table.module.css';

const control = { [CONTROL_ATTRIBUTE]: '' };
const ROW_HEIGHT = 34;
const COLUMN_WIDTH = 140;

function emptyTable(): TableData {
  const [a, b] = [newLocalId(), newLocalId()];
  return {
    columns: {
      [a]: { name: '', kind: 'text', order: 1 },
      [b]: { name: '', kind: 'text', order: 2 },
    },
    rows: { [newLocalId()]: { order: 1, cells: {} }, [newLocalId()]: { order: 2, cells: {} } },
    sort: null,
  };
}

function Sums({ data }: { readonly data: TableData }) {
  const columns = columnsOf(data);
  const sums = columns.map((column) => columnSum(data, column));
  if (sums.every((sum) => sum === null)) return null;
  return (
    <tfoot>
      <tr>
        <td className={styles.handle} />
        {sums.map((sum, index) => (
          <td key={columns[index]?.id ?? index} className={styles.sum}>
            {sum === null ? '' : `Σ ${formatNumber(sum)}`}
          </td>
        ))}
      </tr>
    </tfoot>
  );
}

/** Столбцы без своей ширины не сжимаются уже этого: дальше таблица прокручивается вбок. */
const AUTO_COLUMN_MIN = 80;
const HANDLE_WIDTH = 24;

interface PreviewWidth {
  readonly id: string;
  readonly width: number;
}

/** Ширины столбцов; последний всегда занимает остаток, чтобы границы тянулись ровно за курсором. */
function columnWidths(columns: readonly Column[], preview: PreviewWidth | null) {
  return columns.map((column, index) => {
    if (index === columns.length - 1) return undefined;
    return preview?.id === column.id ? preview.width : column.width;
  });
}

function TableView({ element, data }: ElementViewProps<TableData>) {
  const runtime = useElementRuntime();
  const ref = useMeasuredHeight(element.id);
  const [preview, setPreview] = useState<PreviewWidth | null>(null);
  const update = (changes: TableChanges): void => {
    runtime.updateData(element.id, changes);
  };
  const columns = columnsOf(data);
  const rows = rowsOf(data);
  const widths = columnWidths(columns, preview);
  const minWidth = widths.reduce<number>(
    (sum, width) => sum + (width ?? AUTO_COLUMN_MIN),
    HANDLE_WIDTH,
  );
  const step = (rowId: string, columnId: string) => (move: CellStep) => {
    const row = rows[rows.findIndex((item) => item.id === rowId) + move.row];
    const column = columns[columns.findIndex((item) => item.id === columnId) + move.column];
    if (column === undefined) return;
    if (row !== undefined) focusCell(ref.current, row.id, column.id);
    else if (move.create) {
      const created = newLocalId();
      update(appendRow(data, created));
      focusCell(ref.current, created, column.id);
    }
  };
  return (
    <div ref={ref} className={styles.table}>
      <div className={styles.bar}>
        <span>{t('elements.table.title', { rows: rows.length, columns: columns.length })}</span>
      </div>
      <div className={styles.scroll}>
        <table className={styles.grid} style={{ minWidth }}>
          <colgroup>
            <col style={{ width: HANDLE_WIDTH }} />
            {columns.map((column, index) => (
              <col key={column.id} style={{ width: widths[index] }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th className={styles.handle} />
              {columns.map((column, index) => (
                <HeaderCell
                  key={column.id}
                  column={column}
                  data={data}
                  resizable={index < columns.length - 1}
                  update={update}
                  onPreviewWidth={(width) => {
                    setPreview(width === null ? null : { id: column.id, width });
                  }}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className={styles.handle}>
                  <MenuButton
                    label={t('elements.table.rowActions')}
                    entries={() => rowMenu(data, row.id, update)}
                  />
                </td>
                {columns.map((column) => (
                  <TableCell
                    key={column.id}
                    rowId={row.id}
                    column={column}
                    cell={row.cells[column.id]}
                    label={column.name === '' ? t('elements.table.untitled') : column.name}
                    onChange={(value) => {
                      update({ rows: { [row.id]: { cells: { [column.id]: value } } } });
                    }}
                    onStep={step(row.id, column.id)}
                    onPasteRange={(lines) => {
                      const start = { rowId: row.id, columnId: column.id };
                      update(fillRange(data, start, lines, newLocalId));
                      focusCell(ref.current, row.id, column.id);
                    }}
                  />
                ))}
              </tr>
            ))}
          </tbody>
          <Sums data={data} />
        </table>
      </div>
      <div className={styles.actions}>
        <button
          {...control}
          type="button"
          className={styles.add}
          onClick={() => {
            update(appendRow(data, newLocalId()));
          }}
        >
          {t('elements.table.addRow')}
        </button>
        <button
          {...control}
          type="button"
          className={styles.add}
          onClick={() => {
            update(appendColumn(data, newLocalId));
          }}
        >
          {t('elements.table.addColumn')}
        </button>
      </div>
    </div>
  );
}

export const table = defineElement<TableData>({
  type: 'table',
  label: () => t('elementTypes.table'),
  dataSchema: TableDataSchema,
  defaultSize: { width: 2 * COLUMN_WIDTH + 24, height: 4 * ROW_HEIGHT },
  minSize: { width: 160, height: 80 },
  resize: 'width',
  richText: false,
  // Отдельного режима правки нет: ячейки, названия и меню строк и столбцов доступны всегда.
  activate: null,
  editOnCreate: false,
  createData: emptyTable,
  View: TableView,
  toPlainText: tableToText,
  toMarkdown: tableToMarkdown,
  fromPastedText: (text) => {
    const data = tableFromText(text, newLocalId);
    if (data === null) return null;
    const columns = Object.keys(data.columns).length;
    const rows = Object.keys(data.rows).length;
    return {
      data,
      width: Math.min(900, columns * COLUMN_WIDTH + 24),
      height: (rows + 3) * ROW_HEIGHT,
    };
  },
});
