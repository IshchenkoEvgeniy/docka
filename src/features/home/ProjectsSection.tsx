import { useMemo, useState } from 'react';
import type { ProjectEntry } from '../../data';
import { currentLanguage, t } from '../../i18n';
import { Button, Segmented } from '../../ui';
import { FolderBar } from './FolderBar';
import { ProjectTile } from './ProjectTile';
import { arrangeProjects, type ProjectOrder } from './projectCard';
import styles from './Home.module.css';

/** Поиск и порядок нужны, когда проектов больше, чем помещается в ряд. */
const TOOLS_FROM = 4;

/** Проекты плитками: поиск по названию, порядок, новый проект. */
export function ProjectsSection({
  entries,
  error,
  now,
  onCreate,
  onDelete,
}: {
  readonly entries: readonly ProjectEntry[] | null;
  readonly error: string | null;
  readonly now: number;
  readonly onCreate: () => void;
  readonly onDelete: (entry: Extract<ProjectEntry, { status: 'ok' }>) => void;
}) {
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<ProjectOrder>('recent');
  const collator = useMemo(() => new Intl.Collator(currentLanguage()), []);
  const shown = entries === null ? null : arrangeProjects(entries, query, order, collator);
  const tools = entries !== null && entries.length >= TOOLS_FROM;
  return (
    <section className={styles.section}>
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>
          {entries === null
            ? t('home.projects')
            : t('home.projectsCount', { count: entries.length })}
        </h2>
        <Button variant="primary" onClick={onCreate}>
          {t('home.newProject')}
        </Button>
      </div>
      <FolderBar />
      {tools && (
        <div className={styles.tools}>
          <input
            className={styles.search}
            type="search"
            value={query}
            placeholder={t('home.search')}
            aria-label={t('home.search')}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
          <Segmented<ProjectOrder>
            label={t('home.order')}
            value={order}
            options={[
              { value: 'recent', label: t('home.orderRecent') },
              { value: 'name', label: t('home.orderName') },
            ]}
            onChange={setOrder}
          />
        </div>
      )}
      {error !== null && <p className={styles.error}>{error}</p>}
      {entries !== null && entries.length === 0 && (
        <div className={styles.emptyState}>
          <p className={styles.empty}>{t('home.empty')}</p>
          <Button variant="primary" onClick={onCreate}>
            {t('home.newProject')}
          </Button>
        </div>
      )}
      {shown !== null && shown.length === 0 && entries !== null && entries.length > 0 && (
        <p className={styles.empty}>{t('home.nothingFound')}</p>
      )}
      <div className={styles.grid}>
        {shown?.map((entry) => (
          <ProjectTile key={entry.folder} entry={entry} now={now} onDelete={onDelete} />
        ))}
      </div>
    </section>
  );
}
