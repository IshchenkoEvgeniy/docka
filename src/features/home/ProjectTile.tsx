import { useState, type CSSProperties } from 'react';
import { isProjectPath, type ProjectEntry } from '../../data';
import { formatDateTime, formatRelativeDays, formatTime, t } from '../../i18n';
import { Button, Menu, cardColor, cx, inkColor, type MenuEntry } from '../../ui';
import { useWorkspace } from '../workspace';
import { daysAgo, projectCover, type ProjectCover } from './projectCard';
import styles from './Home.module.css';

/** Неделя и больше — полная дата: «3 недели назад» читается хуже. */
const RELATIVE_DAYS = 7;

function describe(entry: ProjectEntry, now: number): string {
  if (entry.status !== 'ok') return entry.error;
  if (entry.modifiedAt === null) return t('home.neverChanged');
  const days = daysAgo(entry.modifiedAt, now);
  const time = formatTime(entry.modifiedAt);
  if (days === 0) return t('home.changedToday', { time });
  if (days === 1) return t('home.changedYesterday', { time });
  if (days < RELATIVE_DAYS) return t('home.changedAgo', { ago: formatRelativeDays(-days) });
  return t('home.changed', { date: formatDateTime(entry.modifiedAt) });
}

/** Обложка: цвет проекта, его буквы и набросок карточек доски. */
function Cover({ cover }: { readonly cover: ProjectCover }) {
  const palette = {
    '--cover-background': cardColor(cover.color),
    '--cover-ink': inkColor(cover.color),
  } as CSSProperties; // свои CSS-свойства обложки
  return (
    <span className={styles.cover} style={palette} aria-hidden="true">
      <span className={styles.initials}>{cover.initials}</span>
      {cover.cards.map((card, index) => (
        <span
          key={index}
          className={cx(styles.coverCard, card.tone === 'ink' && styles.coverCardInk)}
          style={{
            left: `${String(card.left)}%`,
            top: `${String(card.top)}%`,
            width: `${String(card.width)}%`,
            height: `${String(card.height)}%`,
          }}
        />
      ))}
    </span>
  );
}

function useTileMenu(
  entry: ProjectEntry,
  onDelete: (entry: Extract<ProjectEntry, { status: 'ok' }>) => void,
): MenuEntry[] {
  const workspace = useWorkspace();
  const entries: MenuEntry[] = [];
  if (isProjectPath(entry.folder))
    entries.push({
      kind: 'action',
      id: 'remove',
      label: t('home.removeFromList'),
      onSelect: () => {
        workspace.removeProjectPath(entry.folder);
      },
    });
  if (entry.status === 'ok')
    entries.push({
      kind: 'action',
      id: 'delete',
      label: t('home.deleteProject'),
      danger: true,
      onSelect: () => {
        onDelete(entry);
      },
    });
  return entries;
}

/** Плитка проекта: обложка, название, когда изменён; удаление и «убрать из списка» — в меню. */
export function ProjectTile({
  entry,
  now,
  onDelete,
}: {
  readonly entry: ProjectEntry;
  readonly now: number;
  readonly onDelete: (entry: Extract<ProjectEntry, { status: 'ok' }>) => void;
}) {
  const workspace = useWorkspace();
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const actions = useTileMenu(entry, onDelete);
  const usable = entry.status === 'ok';
  const external = isProjectPath(entry.folder);
  const name = usable ? entry.meta.name : entry.folder;
  const cover = projectCover(usable ? entry.meta.id : entry.folder, name);
  return (
    <div className={styles.tileWrap}>
      <button
        type="button"
        className={cx(styles.tile, !usable && styles.tileDisabled)}
        disabled={!usable}
        onClick={() => {
          workspace.openProject(entry.folder);
        }}
      >
        <Cover cover={cover} />
        <span className={styles.tileBody}>
          <span className={styles.tileName}>{name}</span>
          <span className={styles.tileMeta}>{describe(entry, now)}</span>
          {(external || !usable) && (
            <span className={styles.tileBadges}>
              {external && <span className={styles.badge}>{t('home.external')}</span>}
              {!usable && <span className={styles.badge}>{t('home.unavailable')}</span>}
            </span>
          )}
          {external && usable && <span className={styles.tilePath}>{entry.folder}</span>}
        </span>
      </button>
      {actions.length > 0 && (
        <Button
          variant="ghost"
          className={styles.tileMenu}
          aria-label={t('home.projectActions', { name })}
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            setMenuAt({ x: rect.right, y: rect.bottom + 4 });
          }}
        >
          {t('home.projectActionsIcon')}
        </Button>
      )}
      {menuAt !== null && (
        <Menu
          title={name}
          closeLabel={t('common.close')}
          entries={actions}
          position={menuAt}
          onClose={() => {
            setMenuAt(null);
          }}
        />
      )}
    </div>
  );
}
