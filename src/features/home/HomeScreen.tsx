import { useState } from 'react';
import { THEMES, type Theme } from '../../core';
import { t } from '../../i18n';
import { Button, Segmented } from '../../ui';
import { useWorkspace, useWorkspaceState } from '../workspace';
import { NewProjectDialog } from './NewProjectDialog';
import { ProjectsSection } from './ProjectsSection';
import { useProjects } from './useProjects';
import type { ProjectEntry } from '../../data';
import { DeleteProjectDialog } from './DeleteProjectDialog';
import styles from './Home.module.css';

function Favorites() {
  const workspace = useWorkspace();
  const favorites = useWorkspaceState((state) => state.settings.favorites);
  if (favorites.length === 0) return null;
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{t('home.favorites')}</h2>
      <div className={styles.chips}>
        {favorites.map((favorite) => (
          <span key={`${favorite.projectFolder}/${favorite.boardId}`} className={styles.favorite}>
            <Button
              onClick={() => {
                workspace.openProject(favorite.projectFolder, favorite.boardId);
              }}
            >
              {t('home.favoriteChip', { title: favorite.title })}
            </Button>
            <Button
              variant="ghost"
              aria-label={t('home.unfavorite', { title: favorite.title })}
              title={t('home.unfavorite', { title: favorite.title })}
              onClick={() => {
                workspace.toggleFavorite(favorite);
              }}
            >
              {t('tags.deleteIcon')}
            </Button>
          </span>
        ))}
      </div>
    </section>
  );
}

/** Главный экран: проекты плитками, избранные доски, новый проект, тема. */
export function HomeScreen() {
  const workspace = useWorkspace();
  const { services } = workspace;
  const theme = useWorkspaceState((state) => state.settings.theme);
  const inboxCount = useWorkspaceState((state) => state.inbox.length);
  const projectPaths = useWorkspaceState((state) => state.settings.projectPaths);
  const { entries, error, reload } = useProjects(services, projectPaths);
  const [deleting, setDeleting] = useState<Extract<ProjectEntry, { status: 'ok' }> | null>(null);
  const [creating, setCreating] = useState(false);
  const themeOptions = THEMES.map((value) => ({ value, label: t(`settings.theme.${value}`) }));
  return (
    <div className={styles.home}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.logo} aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <div>
            <h1 className={styles.title}>{t('app.title')}</h1>
            <p className={styles.subtitle}>{t('home.subtitle')}</p>
          </div>
        </div>
        <div className={styles.headerActions}>
          <Segmented<Theme>
            label={t('settings.theme.label')}
            value={theme}
            options={themeOptions}
            onChange={(value) => {
              workspace.updateSettings({ theme: value });
            }}
          />
          <Button variant="ghost" onClick={workspace.openSettings}>
            {t('home.settings')}
          </Button>
        </div>
      </header>
      <main className={styles.content}>
        {inboxCount > 0 && (
          <p className={styles.inbox} role="status">
            {t('home.inbox', { count: inboxCount })}
          </p>
        )}
        <Favorites />
        <ProjectsSection
          entries={entries}
          error={error}
          now={services.clock.now()}
          onCreate={() => {
            setCreating(true);
          }}
          onDelete={setDeleting}
        />
      </main>
      {creating && (
        <NewProjectDialog
          onClose={() => {
            setCreating(false);
          }}
        />
      )}
      {deleting !== null && (
        <DeleteProjectDialog
          entry={deleting}
          onClose={() => {
            setDeleting(null);
          }}
          onDeleted={() => {
            setDeleting(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
