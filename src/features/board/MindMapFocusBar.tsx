import { useSyncExternalStore } from 'react';
import { useStore } from 'zustand';
import { t } from '../../i18n';
import { Button } from '../../ui';
import type { BoardModel } from './model';
import { mindMapOutline } from './mindMapOutline';
import styles from './MindMapOutline.module.css';

/** Полоса «Фокус на ветке»: какая ветка в фокусе и выход из него. */
export function MindMapFocusBar({ model }: { readonly model: BoardModel }) {
  const focus = useStore(model.settings, (state) => state.mindMapFocus);
  useSyncExternalStore(model.mindMaps.subscribe, model.mindMaps.getSnapshot);
  if (focus === null) return null;
  const title = mindMapOutline(model, focus)?.entries.find((entry) => entry.id === focus)?.title;
  if (title === undefined) return null;
  return (
    <div className={styles.focusBar} role="status">
      <span className={styles.focusText}>{t('mindMap.focus.active', { title })}</span>
      <Button
        variant="ghost"
        onClick={() => {
          model.settings.setState({ mindMapFocus: null });
        }}
      >
        {t('mindMap.focus.exit')}
      </Button>
    </div>
  );
}
