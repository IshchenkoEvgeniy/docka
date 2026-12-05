import { useState } from 'react';
import { t } from '../../i18n';
import { newLocalId } from '../localId';
import { useElementRuntime } from '../runtime';
import { TaskRow } from '../TaskRow';
import { orderAfter, type TaskItem } from '../taskItems';
import styles from './SectionPanel.module.css';

const ROW_CLASSES = {
  item: styles.task,
  check: styles.check,
  text: styles.taskText,
  doneText: styles.doneText,
  remove: styles.remove,
};

/** Вкладка «Задачи»: тот же список, что считает прогресс плашки. */
export function SectionTasks({
  elementId,
  tasks,
}: {
  readonly elementId: string;
  readonly tasks: readonly TaskItem[];
}) {
  const runtime = useElementRuntime();
  const [focusId, setFocusId] = useState<string | null>(null);
  const add = (): void => {
    const id = newLocalId();
    runtime.updateData(elementId, {
      tasks: { [id]: { text: '', done: false, order: orderAfter(tasks.at(-1), undefined) } },
    });
    setFocusId(id);
  };
  const labels = {
    done: t('elements.section.taskDone'),
    item: t('elements.section.task'),
    placeholder: t('elements.section.taskPlaceholder'),
    remove: t('elements.section.removeTask'),
    removeIcon: t('board.find.closeIcon'),
  };
  return (
    <div className={styles.tasks}>
      {tasks.length === 0 && <p className={styles.empty}>{t('elements.section.noTasks')}</p>}
      <ul className={styles.taskList}>
        {tasks.map((item, index) => (
          <TaskRow
            key={`${item.id}:${item.text}`}
            elementId={elementId}
            field="tasks"
            item={item}
            next={tasks[index + 1]}
            focus={item.id === focusId}
            onFocused={setFocusId}
            classes={ROW_CLASSES}
            labels={labels}
          />
        ))}
      </ul>
      <button type="button" className={styles.add} onClick={add}>
        {t('elements.section.addTask')}
      </button>
    </div>
  );
}
