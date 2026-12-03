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
function Cell({ text, cell, header }: { text: Y.Text; cell: TableCell; header: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== cell.text) applyTextChange(text, cellChange(cell, draft));
    setDraft(null);
  };
  const Tag = header ? 'th' : 'td';
  return (
    <Tag>
      <input
        className={styles.cell}
        aria-label={t('documents.views.cell')}
        value={draft ?? cell.text}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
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
            {table.header.map((cell) => (
              <Cell key={cell.from} text={text} cell={cell} header />
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row[0]?.from ?? 0}>
              {row.map((cell) => (
                <Cell key={cell.from} text={text} cell={cell} header={false} />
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
