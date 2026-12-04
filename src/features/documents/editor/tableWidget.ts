import { Facet } from '@codemirror/state';
import { EditorView, WidgetType } from '@codemirror/view';
import type * as Y from 'yjs';
import { cellChange, type BlockTable, type TableCell } from '../../../core';
import { t } from '../../../i18n';
import { appendTableControls, openTableMenu, updateTableControls } from './tableControls';
import {
  clipboardTable,
  editTable,
  pasteTable,
  tableAlignment,
  type CellPosition,
  type TableAction,
  type TableEdit,
} from './tableEdits';

/** При смещении таблицы CodeMirror переиспользует DOM, а обработчики получают новые позиции. */
const mounted = new WeakMap<HTMLElement, TableWidget>();
export const tableUndo = Facet.define<Y.UndoManager, Y.UndoManager | undefined>({
  combine: (values) => values[0],
});

function alignments(source: string): readonly ('left' | 'center' | 'right')[] {
  return tableAlignment(source).map((value) => {
    if (!value.endsWith(':')) return 'left';
    return value.startsWith(':') ? 'center' : 'right';
  });
}

function cellPosition(frame: HTMLElement): CellPosition {
  return { row: Number(frame.dataset.row), column: Number(frame.dataset.column) };
}

export class TableWidget extends WidgetType {
  private readonly rows: readonly (readonly TableCell[])[];
  private readonly columns: number;

  constructor(
    private readonly from: number,
    private readonly source: string,
    table: BlockTable,
    private readonly editable: boolean,
    private readonly match: { readonly from: number; readonly to: number } | null,
  ) {
    super();
    this.columns = table.header.length;
    this.rows = [table.header, ...table.rows.map((row) => row.slice(0, this.columns))];
  }

  override eq(other: TableWidget): boolean {
    return (
      other.from === this.from &&
      other.source === this.source &&
      other.editable === this.editable &&
      other.match?.from === this.match?.from &&
      other.match?.to === this.match?.to
    );
  }

  override get estimatedHeight(): number {
    return this.rows.length * 44 + (this.editable ? 60 : 16);
  }

  toDOM(view: EditorView): HTMLElement {
    const frame = document.createElement('div');
    frame.className = 'cm-md-table-preview';
    frame.dataset.tableStart = String(this.from);
    frame.dataset.row = this.rows.length > 1 ? '1' : '0';
    frame.dataset.column = '0';
    const table = document.createElement('table');
    table.setAttribute('aria-label', t('documents.slash.table'));
    const header = table.createTHead();
    const body = table.createTBody();
    const columns = this.rows[0]?.length ?? 0;
    const alignment = alignments(this.source);
    this.rows.forEach((cells, row) => {
      const tr = (row === 0 ? header : body).insertRow();
      for (let column = 0; column < columns; column += 1) {
        const td = document.createElement(row === 0 ? 'th' : 'td');
        if (row === 0) td.scope = 'col';
        td.dataset.align = alignment[column] ?? 'left';
        const cell = cells[column];
        if (this.matches(cell)) td.dataset.searchMatch = 'true';
        if (cell !== undefined && this.editable) {
          td.append(this.input(view, frame, cell, row, column));
        } else {
          td.textContent = cell?.text ?? '';
        }
        tr.append(td);
      }
    });
    frame.append(table);
    if (this.editable) {
      appendTableControls(frame, (action) => {
        mounted.get(frame)?.action(view, frame, action);
      });
      updateTableControls(frame, cellPosition(frame), this.rows.length, this.columns);
      frame.addEventListener('contextmenu', (event) => {
        if (!(event.target instanceof HTMLInputElement)) return;
        event.preventDefault();
        event.target.focus({ preventScroll: true });
        openTableMenu(frame, event.clientX, event.clientY);
      });
    }
    mounted.set(frame, this);
    return frame;
  }

  private matches(cell: TableCell | undefined): boolean {
    return (
      cell !== undefined &&
      this.match !== null &&
      cell.from < this.match.to &&
      cell.to > this.match.from
    );
  }

  private input(
    view: EditorView,
    frame: HTMLElement,
    cell: TableCell,
    row: number,
    column: number,
  ): HTMLInputElement {
    const input = document.createElement('input');
    input.defaultValue = cell.text;
    input.dataset.row = String(row);
    input.dataset.column = String(column);
    input.setAttribute(
      'aria-label',
      row === 0
        ? t('documents.table.header', { column: column + 1 })
        : t('documents.table.cell', { row, column: column + 1 }),
    );
    input.addEventListener('focus', () => {
      frame.dataset.row = String(row);
      frame.dataset.column = String(column);
      const widget = mounted.get(frame);
      if (widget === undefined) return;
      updateTableControls(frame, { row, column }, widget.rows.length, widget.columns);
      const blockStart = widget.from;
      if (view.state.selection.main.head === blockStart) return;
      // Команда «Блок под курсором» должна действовать на таблицу, пока пользователь правит ячейку.
      view.dispatch({ selection: { anchor: blockStart } });
    });
    input.addEventListener('change', () => {
      mounted.get(frame)?.commit(view, input, row, column);
      const updated = mounted.get(frame)?.rows[row]?.[column];
      if (updated !== undefined) {
        input.defaultValue = updated.text;
        input.value = updated.text;
      }
    });
    input.addEventListener('keydown', (event) => {
      this.handleKey(view, frame, input, event);
    });
    input.addEventListener('paste', (event) => {
      const grid = clipboardTable(event.clipboardData?.getData('text/plain') ?? '');
      const widget = mounted.get(frame);
      if (grid === null || widget === undefined) return;
      event.preventDefault();
      input.value = input.defaultValue;
      widget.applyEdit(view, pasteTable(widget.source, grid, { row, column }));
    });
    return input;
  }

  private handleKey(
    view: EditorView,
    frame: HTMLElement,
    input: HTMLInputElement,
    event: KeyboardEvent,
  ): void {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      const { row, column } = cellPosition(input);
      const next = frame.querySelector<HTMLInputElement>(
        `input[data-row="${String(row + 1)}"][data-column="${String(column)}"]`,
      );
      if (next !== null && !event.shiftKey) next.focus();
      else input.blur();
      return;
    }
    if (
      event.key === 'Tab' &&
      !event.shiftKey &&
      [...frame.querySelectorAll('input')].at(-1) === input
    ) {
      event.preventDefault();
      input.blur();
      mounted.get(frame)?.action(view, frame, 'addRow');
      return;
    }
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    input.value = input.defaultValue;
    input.blur();
  }

  private action(view: EditorView, frame: HTMLElement, action: TableAction): void {
    this.applyEdit(view, editTable(this.source, action, cellPosition(frame)));
  }

  private applyEdit(view: EditorView, edit: TableEdit | null): void {
    if (edit === null || !this.canEdit(view)) return;
    this.dispatch(view, this.from, this.from + this.source.length, edit.text, this.from);
    const { row, column } = edit.focus;
    view.dom
      .querySelector<HTMLInputElement>(
        `[data-table-start="${String(this.from)}"] input[data-row="${String(row)}"][data-column="${String(column)}"]`,
      )
      ?.focus();
  }

  private canEdit(view: EditorView): boolean {
    return (
      !view.state.readOnly &&
      view.state.facet(EditorView.editable) &&
      view.state.sliceDoc(this.from, this.from + this.source.length) === this.source
    );
  }

  private commit(view: EditorView, input: HTMLInputElement, row: number, column: number): void {
    const cell = this.rows[row]?.[column];
    // При правке этой ячейки с другого устройства или удалении таблицы старый ввод
    // не должен перезаписать новый текст и соседние блоки.
    if (cell?.text !== input.defaultValue || cell.text === input.value || !this.canEdit(view))
      return;
    const change = cellChange(cell, input.value);
    this.dispatch(view, this.from + change.from, this.from + change.to, change.insert);
  }

  private dispatch(
    view: EditorView,
    from: number,
    to: number,
    insert: string,
    anchor?: number,
  ): void {
    const undo = view.state.facet(tableUndo);
    undo?.stopCapturing();
    view.dispatch({
      changes: { from, to, insert },
      selection: anchor === undefined ? undefined : { anchor },
      userEvent: 'input.table',
    });
    undo?.stopCapturing();
  }

  override updateDOM(frame: HTMLElement, _view: EditorView, previous: this): boolean {
    if (
      !this.editable ||
      this.editable !== previous.editable ||
      this.rows.length !== previous.rows.length ||
      this.rows.some((row, index) => row.length !== previous.rows[index]?.length) ||
      alignments(this.source).join() !== alignments(previous.source).join()
    )
      return false;
    mounted.set(frame, this);
    frame.dataset.tableStart = String(this.from);
    for (const input of frame.querySelectorAll('input')) {
      const cell = this.rows[Number(input.dataset.row)]?.[Number(input.dataset.column)];
      const value = cell?.text;
      if (input.parentElement !== null)
        input.parentElement.dataset.searchMatch = String(this.matches(cell));
      if (value === undefined || (input.matches(':focus') && input.value !== input.defaultValue))
        continue;
      input.defaultValue = value;
      input.value = value;
    }
    return true;
  }
}
