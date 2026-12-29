import { useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { CONTROL_ATTRIBUTE } from '../canvas';
import { cx } from '../ui';
import { newLocalId } from './localId';
import { useElementRuntime } from './runtime';
import {
  TASK_TEXT_LIMIT,
  orderAfter,
  taskLines,
  tasksAfter,
  type TaskItem,
  type TaskItemData,
} from './taskItems';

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

/** Поле текста соседнего пункта: предыдущего, а у первого — следующего. */
function neighborField(field: HTMLElement): HTMLInputElement | null {
  const row = field.closest('li');
  const neighbor = row?.previousElementSibling ?? row?.nextElementSibling;
  return neighbor?.querySelector<HTMLInputElement>('input:not([type="checkbox"])') ?? null;
}

/** Удаляемая строка исчезнет вместе с фокусом, и следующий Delete удалил бы всю карточку. */
function focusNextTo(button: HTMLElement): void {
  const list = button.closest('li')?.parentElement;
  const target = neighborField(button) ?? list?.nextElementSibling;
  if (target instanceof HTMLElement) target.focus();
}

/**
 * Пункт задач: отметка, текст, Enter — новый пункт ниже, Backspace в пустом — удалить.
 * Текст записывается при уходе с поля: одна правка — один шаг отмены.
 */
export function TaskRow({ elementId, field, item, next, focus, onFocused, ...rest }: TaskRowProps) {
  const { classes, labels } = rest;
  const runtime = useElementRuntime();
  const [text, setText] = useState(item.text);
  const [known, setKnown] = useState(item.text);
  // Текст изменили снаружи (отмена, другое устройство): набранное, но не записанное, не затирается.
  if (known !== item.text) {
    setKnown(item.text);
    if (text === known) setText(item.text);
  }
  const update = (changes: Partial<TaskItemData>) => {
    runtime.updateData(elementId, { [field]: { [item.id]: changes } });
  };
  const commit = (): void => {
    if (text !== item.text) update({ text });
  };
  /** Список из буфера: первая строка — в этот пункт, остальные — новыми пунктами одной командой. */
  const onPaste = (event: ClipboardEvent<HTMLInputElement>): void => {
    const lines = taskLines(event.clipboardData.getData('text/plain'));
    const [first, ...others] = lines;
    if (first === undefined || others.length === 0) return;
    event.preventDefault();
    const input = event.currentTarget;
    const start = input.selectionStart ?? text.length;
    const rest = text.slice(input.selectionEnd ?? start);
    const own = `${text.slice(0, start)}${first}${rest}`.slice(0, TASK_TEXT_LIMIT);
    setText(own);
    runtime.updateData(elementId, {
      [field]: { [item.id]: { text: own }, ...tasksAfter(others, item, next, newLocalId) },
    });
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
      // Зажатый Backspace стирает текст и останавливается; единственный пункт остаётся.
      const neighbor = neighborField(event.currentTarget);
      if (event.repeat || neighbor === null) return;
      // Без переноса фокуса следующий Backspace удалил бы всю выделенную карточку.
      neighbor.focus();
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
        maxLength={TASK_TEXT_LIMIT}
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
        onPaste={onPaste}
        onKeyDown={onKeyDown}
      />
      {labels.remove !== undefined && (
        <button
          {...control}
          type="button"
          className={classes.remove}
          aria-label={labels.remove}
          title={labels.remove}
          onClick={(event) => {
            focusNextTo(event.currentTarget);
            update({ removed: true });
          }}
        >
          {labels.removeIcon}
        </button>
      )}
    </li>
  );
}
