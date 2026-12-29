import { useRef, useState, type PointerEvent } from 'react';
import { CONTROL_ATTRIBUTE } from '../../canvas';
import { t } from '../../i18n';
import { cx } from '../../ui';
import { newLocalId } from '../localId';
import type { TableChanges } from './edits';
import { MenuButton } from './MenuButton';
import { COLUMN_NAME_LIMIT, optionsOf, type Column, type TableData } from './model';
import { optionChanges } from './options';
import { clampWidth, columnMenu } from './tableMenu';
import styles from './Table.module.css';

const control = { [CONTROL_ATTRIBUTE]: '' };

type Update = (changes: TableChanges) => void;

function LazyField({
  value,
  label,
  placeholder = label,
  className,
  maxLength,
  onCommit,
}: {
  readonly value: string;
  readonly label: string;
  readonly placeholder?: string;
  readonly className: string | undefined;
  readonly maxLength?: number;
  readonly onCommit: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  const cancelled = useRef(false);
  return (
    <input
      {...control}
      className={className}
      aria-label={label}
      placeholder={placeholder}
      value={text}
      maxLength={maxLength}
      onChange={(event) => {
        setText(event.target.value);
      }}
      onBlur={() => {
        const discard = cancelled.current;
        cancelled.current = false;
        if (!discard && text !== value) onCommit(text);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          cancelled.current = true;
          setText(value);
        }
        if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
      }}
    />
  );
}

/** Граница столбца: ширина меняется на месте и записывается один раз, на отпускании. */
function ResizeGrip({
  onPreview,
  onCommit,
}: {
  readonly onPreview: (width: number | null) => void;
  readonly onCommit: (width: number) => void;
}) {
  const start = useRef<{ x: number; width: number; zoom: number } | null>(null);
  const widthAt = (event: PointerEvent): number | null =>
    start.current === null
      ? null
      : clampWidth(start.current.width + (event.clientX - start.current.x) / start.current.zoom);
  return (
    <span
      {...control}
      className={styles.grip}
      aria-hidden="true"
      onPointerDown={(event) => {
        const cell = event.currentTarget.closest('th');
        if (event.button !== 0 || cell === null) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        const width = cell.offsetWidth;
        start.current = {
          x: event.clientX,
          width,
          zoom: cell.getBoundingClientRect().width / width,
        };
      }}
      onPointerMove={(event) => {
        const width = widthAt(event);
        if (width !== null) onPreview(width);
      }}
      onPointerUp={(event) => {
        const width = widthAt(event);
        const moved = start.current !== null && event.clientX !== start.current.x;
        start.current = null;
        onPreview(null);
        if (width !== null && moved) onCommit(width);
      }}
      onPointerCancel={() => {
        start.current = null;
        onPreview(null);
      }}
    />
  );
}

/** Заголовок столбца: название правится на месте, остальное — в меню кнопки. */
export function HeaderCell({
  column,
  data,
  resizable,
  update,
  onPreviewWidth,
}: {
  readonly column: Column;
  readonly data: TableData;
  /** Последний столбец занимает остаток ширины таблицы. */
  readonly resizable: boolean;
  readonly update: Update;
  readonly onPreviewWidth: (width: number | null) => void;
}) {
  const ref = useRef<HTMLTableCellElement>(null);
  const patch = (changes: TableChanges) => {
    update({ columns: { [column.id]: changes } });
  };
  const sort = data.sort?.column === column.id ? data.sort : null;
  const options = optionsOf(column)
    .map((option) => option.name)
    .join(', ');
  return (
    <th ref={ref} aria-sort={sort === null ? 'none' : sort.descending ? 'descending' : 'ascending'}>
      <div className={styles.header}>
        <LazyField
          key={column.name}
          className={cx(styles.input, styles.name)}
          value={column.name}
          maxLength={COLUMN_NAME_LIMIT}
          label={t('elements.table.columnName')}
          placeholder={t('elements.table.untitled')}
          onCommit={(name) => {
            patch({ name });
          }}
        />
        {sort !== null && (
          <span className={styles.sorted} aria-hidden="true">
            {sort.descending ? '↓' : '↑'}
          </span>
        )}
        <MenuButton
          label={t('elements.table.columnActions')}
          entries={() => columnMenu(data, column, ref.current?.offsetWidth ?? 0, update)}
        />
      </div>
      {column.kind === 'select' && (
        <LazyField
          key={options}
          className={cx(styles.input, styles.options)}
          value={options}
          label={t('elements.table.options')}
          onCommit={(text) => {
            patch({ options: optionChanges(column, text, newLocalId) });
          }}
        />
      )}
      {resizable && (
        <ResizeGrip
          onPreview={onPreviewWidth}
          onCommit={(width) => {
            patch({ width });
          }}
        />
      )}
    </th>
  );
}
