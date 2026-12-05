import { useCallback, useEffect, useMemo, useSyncExternalStore, type KeyboardEvent } from 'react';
import { useStore } from 'zustand';
import type { CameraControls } from '../../canvas';
import { definitionFor } from '../../elements';
import { t } from '../../i18n';
import { Button } from '../../ui';
import { elementLinks } from './elementLinks';
import type { BoardModel } from './model';
import { focusElement } from './view';
import styles from './ElementPanel.module.css';

const isTextField = (node: HTMLElement) =>
  node.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName);

/** Отмена и повтор доски работают и из окна; прочие клавиши окна до доски не доходят. */
const isUndoCombo = (event: KeyboardEvent) =>
  (event.ctrlKey || event.metaKey) && ['z', 'y', 'я', 'н'].includes(event.key.toLowerCase());

interface PanelProps {
  readonly model: BoardModel;
  readonly controls: CameraControls;
}

/**
 * Окно элемента сбоку от карты (activate = 'panel', ADR 0018). Пока окно закрыто, подписка
 * одна — на panelId: доска не перерисовывает окно на каждую правку документа.
 */
export function ElementPanel({ model, controls }: PanelProps) {
  const panelId = useStore(model.overlay, (state) => state.panelId);
  if (panelId === null) return null;
  return <OpenPanel key={panelId} model={model} controls={controls} panelId={panelId} />;
}

function useEscapeToClose(close: () => void): void {
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent): void => {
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
  }, [close]);
}

/** Окно открыто: подписано на элемент и стрелки — правки с любого устройства видны сразу. */
function OpenPanel({ model, controls, panelId }: PanelProps & { readonly panelId: string }) {
  const elements = useSyncExternalStore(model.elements.subscribe, model.elements.getSnapshot);
  const connections = useSyncExternalStore(
    model.connections.subscribe,
    model.connections.getSnapshot,
  );
  const element = elements.get(panelId);
  const close = useCallback(() => {
    model.overlay.setState({ panelId: null });
  }, [model]);
  // Нет элемента (undefined !== null) или он в корзине — окно закрывается.
  const gone = element?.deletedAt !== null;
  useEffect(() => {
    if (gone) close();
  }, [gone, close]);
  useEscapeToClose(close);
  const links = useMemo(
    () => elementLinks(model, panelId, connections, elements),
    [model, panelId, connections, elements],
  );
  const goTo = useCallback(
    (elementId: string) => {
      focusElement(model, controls, elementId);
      const target = model.elements.getSnapshot().get(elementId);
      if (target !== undefined && definitionFor(target.type).activate === 'panel')
        model.overlay.setState({ panelId: elementId });
    },
    [model, controls],
  );
  if (element === undefined || gone) return null;
  const { Panel, label } = definitionFor(element.type);
  if (Panel === null) return null;
  return (
    <aside
      className={styles.panel}
      aria-label={label()}
      data-element-panel={element.id}
      onKeyDown={(event) => {
        // Delete на галочке в окне не должен удалять выделенную секцию на доске.
        if (!isUndoCombo(event)) event.stopPropagation();
      }}
    >
      <Button
        className={styles.close}
        variant="ghost"
        aria-label={t('common.close')}
        onClick={close}
      >
        {t('board.find.closeIcon')}
      </Button>
      <Panel element={element} links={links} goTo={goTo} />
    </aside>
  );
}
