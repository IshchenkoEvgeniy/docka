import { useState, type KeyboardEvent } from 'react';
import { CONTROL_ATTRIBUTE } from '../canvas';
import { cx } from '../ui';
import { newLocalId } from './localId';
import { useElementRuntime } from './runtime';
import { orderAfter, type TaskItem, type TaskItemData } from './taskItems';

const control = { [CONTROL_ATTRIBUTE]: '' };

/** CSS-модули дают string | undefined: класс может отсутствовать. */
export interface TaskRowClasses {
  readonly item?: string | undefined;
  readonly check?: string | undefined;
  readonly text?: string | undefined;
  readonly doneText?: string | undefined;
  readonly remove?: string | undefined;
}

export interface TaskRowLabels {
  readonly done: string;
  readonly item: string;
  readonly placeholder: string;
  /** Есть — у строки кнопка удаления (окно секции). */
  readonly remove?: string;
  readonly removeIcon?: string;
}

interface TaskRowProps {
  readonly elementId: string;
  /** Поле data с пунктами: `items` у чек-листа, `tasks` у секции. */
  readonly field: string;
  readonly item: TaskItem;
  readonly next: TaskItem | undefined;
  readonly focus: boolean;
  readonly onFocused: (id: string | null) => void;
  readonly classes: TaskRowClasses;
  readonly labels: TaskRowLabels;
}

/**
 * Пункт задач: отметка, текст, Enter — новый пункт ниже, Backspace в пустом — удалить.
 * Текст записывается при уходе с поля: одна правка — один шаг отмены.
 */
export function TaskRow({ elementId, field, item, next, focus, onFocused, ...rest }: TaskRowProps) {
  const { classes, labels } = rest;
  const runtime = useElementRuntime();
  const [text, setText] = useState(item.text);
  const update = (changes: Partial<TaskItemData>) => {
    runtime.updateData(elementId, { [field]: { [item.id]: changes } });
  };
  const commit = (): void => {
    if (text !== item.text) update({ text });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
      const id = newLocalId();
      const order = orderAfter(item, next);
      runtime.updateData(elementId, { [field]: { [id]: { text: '', done: false, order } } });
      onFocused(id);
    } else if (event.key === 'Backspace' && text === '') {
      event.preventDefault();
      update({ removed: true });
    } else if (event.key === 'Escape') {
      event.currentTarget.blur();
    }
  };
  return (
    <li className={classes.item}>
      <input
        {...control}
        type="checkbox"
        className={classes.check}
        checked={item.done}
        aria-label={labels.done}
        onChange={(event) => {
          update({ done: event.target.checked });
        }}
      />
      <input
        {...control}
        className={cx(classes.text, item.done && classes.doneText)}
        value={text}
        autoFocus={focus}
        placeholder={labels.placeholder}
        aria-label={labels.item}
        onFocus={() => {
          onFocused(null);
        }}
        onChange={(event) => {
          setText(event.target.value);
        }}
        onBlur={commit}
        onKeyDown={onKeyDown}
      />
      {labels.remove !== undefined && (
        <button
          {...control}
          type="button"
          className={classes.remove}
          aria-label={labels.remove}
          title={labels.remove}
          onClick={() => {
            update({ removed: true });
          }}
        >
          {labels.removeIcon}
        </button>
      )}
    </li>
  );
}
