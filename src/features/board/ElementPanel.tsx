import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useStore } from 'zustand';
import { definitionFor } from '../../elements';
import { t } from '../../i18n';
import { Button } from '../../ui';
import type { BoardModel } from './model';
import styles from './ElementPanel.module.css';

const isTextField = (node: HTMLElement) =>
  node.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName);

/**
 * Окно элемента сбоку от карты (activate = 'panel', ADR 0018). Подписано на элемент: правки
 * с этого и другого устройства видны сразу; если элемент удалён, окно закрывается.
 */
export function ElementPanel({ model }: { readonly model: BoardModel }) {
  const panelId = useStore(model.overlay, (state) => state.panelId);
  const element = useSyncExternalStore(
    model.elements.subscribe,
    useCallback(
      () => (panelId === null ? undefined : model.elements.getSnapshot().get(panelId)),
      [model, panelId],
    ),
  );
  const close = useCallback(() => {
    model.overlay.setState({ panelId: null });
  }, [model]);
  // Нет элемента (undefined !== null) или он в корзине — окно закрывается.
  const gone = panelId !== null && element?.deletedAt !== null;
  useEffect(() => {
    if (gone) close();
  }, [gone, close]);
  useEffect(() => {
    if (panelId === null) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      // Окно ловит Escape раньше горячих клавиш доски: закрыть окно, а не снять выделение.
      event.stopPropagation();
      // Первый Escape выходит из поля ввода (задача, заметки), второй закрывает окно.
      // Смотрим на цель события: поле могло уже потерять фокус в своём обработчике Escape.
      const field = event.target;
      if (field instanceof HTMLElement && isTextField(field)) field.blur();
      else close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
    };
  }, [panelId, close]);
  if (element === undefined || gone) return null;
  const { Panel, label } = definitionFor(element.type);
  if (Panel === null) return null;
  return (
    <aside className={styles.panel} aria-label={label()} data-element-panel={element.id}>
      <Button
        className={styles.close}
        variant="ghost"
        aria-label={t('common.close')}
        onClick={close}
      >
        {t('board.find.closeIcon')}
      </Button>
      <Panel element={element} />
    </aside>
  );
}
