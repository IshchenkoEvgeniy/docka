import { useState } from 'react';
import { z } from 'zod';
import { CONTROL_ATTRIBUTE } from '../../canvas';
import { escapeMarkdown, richTextToPlain } from '../../core';
import { t } from '../../i18n';
import { cardColor } from '../../ui';
import { defineElement } from '../defineElement';
import { singleLine } from '../markdown';
import { newLocalId } from '../localId';
import { TaskItemsSchema, countTasks, liveTaskItems, type TaskItem } from '../taskItems';
import { TaskRow } from '../TaskRow';
import { useElementRuntime } from '../runtime';
import { TextBlock, useMeasuredHeight } from '../text';
import type { ElementViewProps } from '../types';
import styles from './Checklist.module.css';

const ChecklistDataSchema = z.object({ items: TaskItemsSchema.optional() });
type ChecklistData = z.infer<typeof ChecklistDataSchema>;

const control = { [CONTROL_ATTRIBUTE]: '' };

const liveItems = (data: ChecklistData): TaskItem[] => liveTaskItems(data.items);

const ROW_CLASSES = {
  item: styles.item,
  check: styles.check,
  text: styles.text,
  doneText: styles.doneText,
};

function ChecklistView({ element, data, editing }: ElementViewProps<ChecklistData>) {
  const runtime = useElementRuntime();
  const ref = useMeasuredHeight(element.id);
  const [focusId, setFocusId] = useState<string | null>(null);
  const items = liveItems(data);
  const done = items.filter((item) => item.done).length;
  const add = (): void => {
    const id = newLocalId();
    const order = (items.at(-1)?.order ?? 0) + 1;
    runtime.updateData(element.id, { items: { [id]: { text: '', done: false, order } } });
    setFocusId(id);
  };
  return (
    <div ref={ref} className={styles.checklist} style={{ background: cardColor(element.color) }}>
      <div className={styles.header}>
        <div className={styles.title}>
          <TextBlock
            element={element}
            legacyText=""
            editing={editing}
            placeholder={t('elements.checklist.title')}
          />
        </div>
        <span className={styles.progress}>{`${String(done)}/${String(items.length)}`}</span>
      </div>
      <ul className={styles.items}>
        {items.map((item, index) => (
          <TaskRow
            key={`${item.id}:${item.text}`}
            elementId={element.id}
            field="items"
            classes={ROW_CLASSES}
            labels={{
              done: t('elements.checklist.done'),
              item: t('elements.checklist.item'),
              placeholder: t('elements.checklist.itemPlaceholder'),
            }}
            item={item}
            next={items[index + 1]}
            focus={item.id === focusId}
            onFocused={setFocusId}
          />
        ))}
      </ul>
      <button {...control} type="button" className={styles.add} onClick={add}>
        {t('elements.checklist.add')}
      </button>
    </div>
  );
}

export const checklist = defineElement<ChecklistData>({
  type: 'checklist',
  label: () => t('elementTypes.checklist'),
  dataSchema: ChecklistDataSchema,
  defaultSize: { width: 280, height: 140 },
  minSize: { width: 180, height: 80 },
  resize: 'width',
  richText: true,
  activate: 'edit',
  editOnCreate: false,
  createData: () => ({ items: { [newLocalId()]: { text: '', done: false, order: 1 } } }),
  View: ChecklistView,
  openTasks: (data) => {
    const count = countTasks(liveItems(data));
    return count.total - count.done;
  },
  summary: (data) => {
    const count = countTasks(liveItems(data));
    return `tasks=${String(count.done)}/${String(count.total)}`;
  },
  toPlainText: (data, rich) => {
    const title = rich === null ? '' : richTextToPlain(rich);
    const lines = liveItems(data).map((item) => `${item.done ? '[x]' : '[ ]'} ${item.text}`);
    return [title, ...lines].filter((line) => line !== '').join('\n');
  },
  toMarkdown: (data, rich) => {
    const title = singleLine(rich);
    const items = liveItems(data)
      .filter((item) => item.text.trim() !== '')
      .map((item) => `- [${item.done ? 'x' : ' '}] ${escapeMarkdown(item.text)}`);
    return [title === '' ? '' : `**${escapeMarkdown(title)}**`, items.join('\n')]
      .filter((part) => part !== '')
      .join('\n\n');
  },
  toRichText: (_data, rich) => rich ?? [],
});
