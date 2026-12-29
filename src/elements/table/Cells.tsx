import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { CONTROL_ATTRIBUTE } from '../../canvas';
import { cellFromText, pastedRange } from './edits';
import { CELL_TEXT_LIMIT, optionsOf, type Cell, type Column } from './model';
import { CELL_ATTRIBUTE, stepFromKey, type CellStep } from './navigation';
import { splitTsv } from './tsv';
import styles from './Table.module.css';

const control = { [CONTROL_ATTRIBUTE]: '' };

interface CellProps {
  readonly column: Column;
  readonly cell: Cell | undefined;
  readonly label: string;
  /** Записать значение ячейки (одна правка — один шаг отмены). */
  readonly onChange: (value: Cell) => void;
  /** Перейти к соседней ячейке; уход из ячейки записывает введённое. */
  readonly onStep: (step: CellStep) => void;
  readonly onPasteRange: (lines: readonly (readonly string[])[]) => void;
}

/** Текст и число: запись при уходе из ячейки, Escape возвращает прежнее значение. */
function TextCell({ column, cell, label, onChange, onStep, onPasteRange }: CellProps) {
  const initial = cell === undefined || cell === null ? '' : String(cell);
  const [text, setText] = useState(initial);
  const cancelled = useRef(false);
  const commit = (): void => {
    const discard = cancelled.current;
    cancelled.current = false;
    if (!discard && text !== initial) onChange(cellFromText(column, text));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      cancelled.current = true;
      setText(initial);
      event.currentTarget.blur();
      return;
    }
    const step = stepFromKey(event);
    if (step === null) return;
    event.preventDefault();
    onStep(step);
  };
  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>): void => {
    const pasted = event.clipboardData.getData('text/plain');
    const range = pastedRange(pasted);
    const single = splitTsv(pasted)[0]?.[0] ?? '';
    if (range !== null) {
      event.preventDefault();
      onPasteRange(range);
    } else if (single !== pasted) {
      // Одна ячейка из Excel приходит с лишним переводом строки, а многострочная — ещё и в кавычках.
      event.preventDefault();
      const field = event.currentTarget;
      field.setRangeText(single, field.selectionStart, field.selectionEnd, 'end');
      setText(field.value.slice(0, CELL_TEXT_LIMIT));
    }
  };
  return (
    <textarea
      {...control}
      className={column.kind === 'number' ? styles.numberInput : styles.input}
      rows={1}
      inputMode={column.kind === 'number' ? 'decimal' : 'text'}
      enterKeyHint="next"
      aria-label={label}
      value={text}
      maxLength={CELL_TEXT_LIMIT}
      onChange={(event) => {
        setText(event.target.value);
      }}
      onBlur={commit}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
    />
  );
}

function CellField(props: CellProps) {
  const { column, cell, label, onChange, onStep } = props;
  /** У списка стрелки выбирают вариант, поэтому к соседям ведёт только Enter. */
  const stepOn = (keys: 'all' | 'enter') => (event: KeyboardEvent) => {
    if (keys === 'enter' && event.key !== 'Enter') return;
    const step = stepFromKey(event);
    if (step === null) return;
    event.preventDefault();
    onStep(step);
  };
  if (column.kind === 'checkbox')
    return (
      <input
        {...control}
        type="checkbox"
        className={styles.check}
        aria-label={label}
        checked={cell === true}
        onKeyDown={stepOn('all')}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
    );
  if (column.kind === 'select')
    return (
      <select
        {...control}
        className={styles.input}
        aria-label={label}
        value={typeof cell === 'string' ? cell : ''}
        onKeyDown={stepOn('enter')}
        onChange={(event) => {
          onChange(event.target.value === '' ? null : event.target.value);
        }}
      >
        <option value="" />
        {optionsOf(column).map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    );
  return <TextCell key={String(cell)} {...props} />;
}

export function TableCell({ rowId, ...props }: CellProps & { readonly rowId: string }) {
  return (
    <td {...{ [CELL_ATTRIBUTE]: `${rowId}:${props.column.id}` }}>
      <CellField {...props} />
    </td>
  );
}
