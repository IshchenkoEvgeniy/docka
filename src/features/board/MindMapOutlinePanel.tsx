import { useSyncExternalStore, type CSSProperties } from 'react';
import { useStore } from 'zustand';
import { useInteraction, type CameraControls } from '../../canvas';
import { t } from '../../i18n';
import { Button, cx } from '../../ui';
import type { BoardModel } from './model';
import {
  goToMindMapNode,
  mindMapOutline,
  toggleMindMapFocus,
  type OutlineEntry,
} from './mindMapOutline';
import styles from './MindMapOutline.module.css';

function OutlineRow({
  entry,
  current,
  focused,
  onPick,
}: {
  readonly entry: OutlineEntry;
  readonly current: boolean;
  readonly focused: boolean;
  readonly onPick: (id: string) => void;
}) {
  // Отступ уровня — своё CSS-свойство; значение берёт стиль строки.
  const depth = { '--outline-depth': entry.depth } as CSSProperties;
  return (
    <li>
      {entry.arcTitle !== null && (
        <p className={styles.arcTitle} style={depth}>
          {entry.arcTitle === '' ? t('mindMap.arc.untitled') : entry.arcTitle}
        </p>
      )}
      <button
        type="button"
        className={cx(
          styles.row,
          entry.hidden && styles.hidden,
          current && styles.current,
          focused && styles.focused,
        )}
        style={depth}
        title={entry.title}
        onClick={() => {
          onPick(entry.id);
        }}
      >
        {entry.number !== '' && <span className={styles.number}>{entry.number}</span>}
        <span className={styles.text}>{entry.title}</span>
        {entry.collapsed && <span className={styles.badge}>{t('mindMap.outline.collapsed')}</span>}
        <span
          className={styles.words}
          aria-label={t('mindMap.outline.words', { count: entry.words })}
        >
          {entry.words}
        </span>
      </button>
    </li>
  );
}

/**
 * Панель «Структура»: карта списком с номерами, как оглавление сюжета. Нажатие на строку
 * показывает карточку на доске; свёрнутые ветки видны в списке приглушёнными.
 */
export function MindMapOutlinePanel({
  model,
  controls,
}: {
  readonly model: BoardModel;
  readonly controls: CameraControls;
}) {
  const nodeId = useStore(model.settings, (state) => state.mindMapOutline);
  const focus = useStore(model.settings, (state) => state.mindMapFocus);
  const selection = useInteraction(model.interaction, (state) => state.selection);
  useSyncExternalStore(model.mindMaps.subscribe, model.mindMaps.getSnapshot);
  const outline = nodeId === null ? null : mindMapOutline(model, nodeId);
  if (outline === null) return null;
  const close = (): void => {
    model.settings.setState({ mindMapOutline: null });
  };
  const pick = (id: string): void => {
    goToMindMapNode(model, controls, id);
  };
  return (
    <aside className={styles.panel} aria-label={t('mindMap.outline.title')}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>{t('mindMap.outline.title')}</h2>
          <p className={styles.stats}>
            {t('mindMap.outline.stats', {
              branches: t('mindMap.outline.branches', { count: outline.entries.length - 1 }),
              words: t('mindMap.outline.words', { count: outline.words }),
            })}
          </p>
        </div>
        <Button variant="ghost" aria-label={t('common.close')} onClick={close}>
          {t('board.find.closeIcon')}
        </Button>
      </header>
      <ol className={styles.list}>
        {outline.entries.map((entry) => (
          <OutlineRow
            key={entry.id}
            entry={entry}
            current={selection.has(entry.id)}
            focused={focus === entry.id}
            onPick={pick}
          />
        ))}
      </ol>
      <footer className={styles.footer}>
        <Button
          onClick={() => {
            if (focus === null) toggleMindMapFocus(model, outline.rootId);
            else model.settings.setState({ mindMapFocus: null });
          }}
        >
          {t(focus === null ? 'mindMap.focus.enterMap' : 'mindMap.focus.exit')}
        </Button>
      </footer>
    </aside>
  );
}
