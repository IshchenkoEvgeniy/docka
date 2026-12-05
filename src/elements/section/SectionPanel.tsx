import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import { LEGEND_STATUSES, LegendStatusSchema } from '../../core';
import { t } from '../../i18n';
import { cardColor, cx } from '../../ui';
import { useElementRuntime } from '../runtime';
import { countTasks } from '../taskItems';
import { TextEditor } from '../text';
import type { ElementPanelProps } from '../types';
import { sectionTasks, type SectionData } from './schema';
import { SectionLinks } from './SectionLinks';
import { SectionScheme } from './SectionScheme';
import { SectionTasks } from './SectionTasks';
import legend from './Section.module.css';
import styles from './SectionPanel.module.css';

type Tab = 'tasks' | 'scheme' | 'notes' | 'links';
const TABS = {
  tasks: 'elements.section.tasks',
  scheme: 'elements.section.schemeTab',
  notes: 'elements.section.notes',
  links: 'elements.section.linksTab',
} as const; // ключи перевода подписей вкладок, по порядку
const TAB_ORDER: readonly Tab[] = ['tasks', 'scheme', 'notes', 'links'];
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

/** Окно секции (ADR 0018): название, статус, «основа», вкладки задач, схемы, заметок и связей. */
export function SectionPanel({ element, data, links, goTo }: ElementPanelProps<SectionData>) {
  const runtime = useElementRuntime();
  const [tab, setTab] = useState<Tab>('tasks');
  const tasks = sectionTasks(data);
  const count = countTasks(tasks);
  const status = data.status ?? null;
  const linkCount = links.incoming.length + links.outgoing.length;
  const badges: Record<Tab, string> = {
    tasks: count.total > 0 ? `${String(count.done)}/${String(count.total)}` : '',
    scheme: '',
    notes: '',
    links: linkCount > 0 ? String(linkCount) : '',
  };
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
        {TAB_ORDER.map((value) => (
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
            {t(TABS[value])}
            {badges[value] !== '' && <span className={styles.tabCount}>{badges[value]}</span>}
          </button>
        ))}
      </div>
      <div
        className={styles.pane}
        role="tabpanel"
        id={`section-pane-${tab}`}
        aria-labelledby={`section-tab-${tab}`}
      >
        {tab === 'tasks' && <SectionTasks elementId={element.id} tasks={tasks} />}
        {tab === 'scheme' && (
          <SectionScheme elementId={element.id} title={data.title} scheme={data.scheme ?? {}} />
        )}
        {tab === 'notes' && <Notes elementId={element.id} />}
        {tab === 'links' && <SectionLinks links={links} goTo={goTo} />}
      </div>
    </div>
  );
}
