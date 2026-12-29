import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import {
  blockTable,
  blockTasks,
  blockColumns,
  cellChange,
  outlineTree,
  toggleTaskChange,
  type BlockRange,
  type TableCell,
} from '../../../core';
import { applyTextChange } from '../../../data';
import { t } from '../../../i18n';
import { useDraft } from '../../../ui';
import styles from './Block.module.css';

/** Текст документа как строка; перечитывается при каждой правке (виды небольшие). */
export function useTextValue(text: Y.Text): string {
  const [value, setValue] = useState(() => text.toJSON());
  useEffect(() => {
    const update = () => {
      setValue(text.toJSON());
    };
    update();
    text.observe(update);
    return () => {
      text.unobserve(update);
    };
  }, [text]);
  return value;
}

interface ViewProps {
  readonly text: Y.Text;
  readonly source: string;
  readonly block: BlockRange;
}

/** Вид «чек-лист»: флажок на карточке меняет `[ ]` на `[x]` в тексте документа. */
export function ChecklistView({ text, source, block }: ViewProps) {
  const tasks = blockTasks(source, block);
  const done = tasks.filter((task) => task.checked).length;
  return (
    <div className={styles.view}>
      <p className={styles.progress}>
        {t('documents.views.progress', { done, total: tasks.length })}
      </p>
      <ul className={styles.tasks}>
        {tasks.map((task) => (
          <li
            key={task.mark}
            style={{ paddingLeft: `calc(${String(task.depth)} * var(--space-4))` }}
          >
            <label className={styles.task}>
              <input
                type="checkbox"
                checked={task.checked}
                onChange={() => {
                  applyTextChange(text, toggleTaskChange(task));
                }}
              />
              <span className={task.checked ? styles.taskDone : undefined}>{task.text}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Ячейка таблицы: правится на месте, сохраняется по Enter и при уходе из поля. */
function Cell({
  text,
  source,
  cell,
  header,
}: {
  readonly text: Y.Text;
  /** Текст, по которому посчитано место ячейки. */
  readonly source: string;
  readonly cell: TableCell;
  readonly header: boolean;
}) {
  const [base, setBase] = useState(cell.text);
  const draft = useDraft(cell.text, (value) => {
    // Место ячейки устарело или в ней уже другое значение (правка с другого устройства сдвинула
    // строки): запись попала бы в чужой кусок документа.
    if (text.toJSON() !== source || cell.text !== base) return;
    applyTextChange(text, cellChange(cell, value));
  });
  const Tag = header ? 'th' : 'td';
  return (
    <Tag>
      <input
        className={styles.cell}
        aria-label={t('documents.views.cell')}
        value={draft.text}
        {...(draft.changed ? { 'data-draft': '' } : {})}
        onChange={(event) => {
          if (!draft.changed) setBase(cell.text);
          draft.change(event.target.value);
        }}
        onBlur={draft.commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') draft.discard();
        }}
      />
    </Tag>
  );
}

/** Вид «таблица»: таблица Markdown с правкой ячеек на карточке. */
export function TableView({ text, source, block }: ViewProps) {
  const table = blockTable(source, block);
  if (table === null) return null;
  return (
    <div className={styles.view}>
      <table className={styles.table}>
        <thead>
          <tr>
            {table.header.map((cell, column) => (
              <Cell key={column} text={text} source={source} cell={cell} header />
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, line) => (
            <tr key={line}>
              {row.map((cell, column) => (
                <Cell key={column} text={text} source={source} cell={cell} header={false} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Есть ли у блока данные для вида; нет — карточка показывает текст. */
export function viewFits(view: string, source: string, block: BlockRange): boolean {
  if (view === 'checklist') return blockTasks(source, block).length > 0;
  if (view === 'table') return blockTable(source, block) !== null;
  if (view === 'mindmap') return outlineTree(source, block, '') !== null;
  if (view === 'columns') return blockColumns(source, block) !== null;
  return false;
}
