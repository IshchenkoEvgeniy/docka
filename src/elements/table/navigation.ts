/** Переход между ячейками с клавиатуры, как в электронных таблицах. */

export const CELL_ATTRIBUTE = 'data-table-cell';

/** down с create: из последней строки — в новую (Enter), стрелка новых строк не добавляет. */
export interface CellStep {
  readonly row: -1 | 0 | 1;
  readonly column: -1 | 0 | 1;
  readonly create: boolean;
}

interface CellKey {
  readonly key: string;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly currentTarget: Element;
}

/**
 * Enter — ниже, Shift+Enter — выше, стрелки — к соседней ячейке, когда курсор у края текста.
 * Alt+Enter — перевод строки внутри ячейки. null — клавишу обрабатывает само поле.
 */
export function stepFromKey(event: CellKey): CellStep | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  if (event.key === 'Enter')
    return { row: event.shiftKey ? -1 : 1, column: 0, create: !event.shiftKey };
  if (event.shiftKey) return null;
  const { selectionStart, selectionEnd, value } =
    event.currentTarget instanceof HTMLTextAreaElement
      ? event.currentTarget
      : { selectionStart: 0, selectionEnd: 0, value: '' };
  if (selectionStart !== selectionEnd && value !== '') {
    const all = selectionStart === 0 && selectionEnd === value.length;
    if (!all) return null;
  }
  const atStart = selectionStart === 0;
  const atEnd = selectionEnd === value.length;
  const step = (row: -1 | 0 | 1, column: -1 | 0 | 1) => ({ row, column, create: false });
  if (event.key === 'ArrowUp' && !value.slice(0, selectionStart).includes('\n')) return step(-1, 0);
  if (event.key === 'ArrowDown' && !value.slice(selectionEnd).includes('\n')) return step(1, 0);
  if (event.key === 'ArrowLeft' && atStart) return step(0, -1);
  if (event.key === 'ArrowRight' && atEnd) return step(0, 1);
  return null;
}

function focusNow(table: HTMLElement, name: string): boolean {
  const cell = table.querySelector(`[${CELL_ATTRIBUTE}="${CSS.escape(name)}"]`);
  const field = cell?.querySelector<HTMLElement>('textarea, select, input');
  if (field === null || field === undefined) return false;
  if (field === document.activeElement) return true;
  field.focus({ preventScroll: true });
  if (field instanceof HTMLTextAreaElement) field.select();
  return true;
}

/**
 * Фокус на ячейку. Запись прошлой ячейки может пересортировать строки или добавить новую,
 * поэтому после перерисовки фокус ставится ещё раз.
 */
export function focusCell(table: HTMLElement | null, rowId: string, columnId: string): void {
  if (table === null) return;
  const name = `${rowId}:${columnId}`;
  focusNow(table, name);
  requestAnimationFrame(() => {
    focusNow(table, name);
  });
}
