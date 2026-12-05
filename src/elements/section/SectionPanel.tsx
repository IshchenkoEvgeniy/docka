import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import { LEGEND_STATUSES, LegendStatusSchema } from '../../core';
import { t } from '../../i18n';
import { cardColor, cx } from '../../ui';
import { useElementRuntime } from '../runtime';
import { countTasks } from '../taskItems';
import { TextEditor } from '../text';
import type { ElementViewProps } from '../types';
import { sectionTasks, type SectionData } from './schema';
import { SectionTasks } from './SectionTasks';
import legend from './Section.module.css';
import styles from './SectionPanel.module.css';

type Tab = 'tasks' | 'notes';
const TABS: readonly Tab[] = ['tasks', 'notes'];
const NO_STATUS = 'none';

function TitleField({ elementId, title }: { readonly elementId: string; readonly title: string }) {
  const runtime = useElementRuntime();
  const [value, setValue] = useState(title);
  const commit = (): void => {
    if (value !== title) runtime.updateData(elementId, { title: value.slice(0, 200) });
  };
  return (
    <input
      className={styles.titleField}
      value={value}
      aria-label={t('elements.section.titleField')}
      placeholder={t('elements.section.untitled')}
      onChange={(event) => {
        setValue(event.target.value);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

function Notes({ elementId }: { readonly elementId: string }) {
  const runtime = useElementRuntime();
  // Текст заметок создаётся при первом открытии вкладки — в эффекте, а не при отрисовке:
  // это запись в документ. ensureText не пересоздаёт уже существующий текст.
  const [fragment, setFragment] = useState<Y.XmlFragment | null>(null);
  useEffect(() => {
    setFragment(runtime.ensureText(elementId, []));
  }, [runtime, elementId]);
  if (fragment === null) return null;
  return (
    <div className={styles.notes}>
      <TextEditor fragment={fragment} runtime={runtime} />
    </div>
  );
}

/** Окно секции (ADR 0018): название, статус, «основа», вкладки «Задачи» и «Заметки». */
export function SectionPanel({ element, data }: ElementViewProps<SectionData>) {
  const runtime = useElementRuntime();
  const [tab, setTab] = useState<Tab>('tasks');
  const tasks = sectionTasks(data);
  const count = countTasks(tasks);
  const status = data.status ?? null;
  return (
    <div className={styles.panel}>
      <header
        className={cx(legend.legend, styles.head)}
        data-status={status ?? undefined}
        data-foundation={data.foundation === true || undefined}
        style={status === null ? { background: cardColor(element.color) } : {}}
      >
        <TitleField key={data.title} elementId={element.id} title={data.title} />
        <div className={styles.controls}>
          <select
            className={styles.status}
            aria-label={t('elements.section.status')}
            value={status ?? NO_STATUS}
            onChange={(event) => {
              const parsed = LegendStatusSchema.safeParse(event.target.value);
              runtime.updateData(element.id, { status: parsed.success ? parsed.data : null });
            }}
          >
            {LEGEND_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`legend.status.${value}`)}
              </option>
            ))}
            <option value={NO_STATUS}>{t('board.menu.noStatus')}</option>
          </select>
          <label className={styles.foundation}>
            <input
              type="checkbox"
              checked={data.foundation === true}
              onChange={(event) => {
                runtime.updateData(element.id, { foundation: event.target.checked });
              }}
            />
            {t('board.menu.foundation')}
          </label>
        </div>
      </header>
      <div className={styles.tabs} role="tablist" aria-label={t('elements.section.tabs')}>
        {TABS.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`section-tab-${value}`}
            aria-selected={tab === value}
            aria-controls={`section-pane-${value}`}
            className={styles.tab}
            onClick={() => {
              setTab(value);
            }}
          >
            {t(`elements.section.${value}`)}
            {value === 'tasks' && count.total > 0 && (
              <span
                className={styles.tabCount}
              >{`${String(count.done)}/${String(count.total)}`}</span>
            )}
          </button>
        ))}
      </div>
      <div
        className={styles.pane}
        role="tabpanel"
        id={`section-pane-${tab}`}
        aria-labelledby={`section-tab-${tab}`}
      >
        {tab === 'tasks' ? (
          <SectionTasks elementId={element.id} tasks={tasks} />
        ) : (
          <Notes elementId={element.id} />
        )}
      </div>
    </div>
  );
}
