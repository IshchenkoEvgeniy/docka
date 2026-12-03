import { useRef, useState, type ComponentPropsWithRef } from 'react';
import { useStore } from 'zustand';
import { createPortal } from 'react-dom';
import type { CameraControls } from '../../canvas';
import { t, type TranslationKey } from '../../i18n';
import { Icon, cx, type IconName } from '../../ui';
import type { AddPickers } from './addMenu';
import type { BoardModel } from './model';
import { CARD_TOOLS, FILE_TOOLS, type PaletteTool } from './paletteTools';
import { TrashDialog } from './TrashDialog';
import { stopDrawing, toggleDrawMode } from './drawingTool';
import { usePaletteDrag, type PaletteGhost } from './usePaletteDrag';
import { useTrashDrop } from './useTrashDrop';
import styles from './Palette.module.css';

interface PaletteButtonProps extends ComponentPropsWithRef<'button'> {
  readonly icon: IconName;
  readonly label: TranslationKey;
  readonly accent?: boolean;
}

function PaletteButton({ icon, label, accent = false, className, ...rest }: PaletteButtonProps) {
  return (
    <button type="button" className={cx(styles.tool, className)} {...rest}>
      <span className={cx(styles.toolIcon, accent && styles.toolIconAccent)}>
        <Icon name={icon} />
      </span>
      <span className={styles.toolLabel}>{t(label)}</span>
    </button>
  );
}

/** «Рисовать»: включает карандаш; его не несут на доску, а рисуют прямо на ней. */
function DrawButton({ model }: { readonly model: BoardModel }) {
  const active = useStore(model.drawing, (state) => state.mode !== null);
  return (
    <PaletteButton
      icon="pen"
      label="board.palette.draw"
      aria-pressed={active}
      className={cx(active && styles.toolActive)}
      onClick={() => {
        if (!stopDrawing(model)) toggleDrawMode(model, 'pen');
      }}
    />
  );
}

/** Значок под пальцем, пока его несут на доску. */
function Ghost({ ghost }: { readonly ghost: PaletteGhost }) {
  return createPortal(
    <div
      className={cx(styles.ghost, ghost.overCanvas && styles.ghostOverCanvas)}
      style={{ left: ghost.client.x, top: ghost.client.y }}
      aria-hidden="true"
    >
      <Icon name={ghost.tool.icon} />
      <span>{t(ghost.tool.label)}</span>
    </div>,
    document.body,
  );
}

/**
 * Панель элементов слева (на телефоне — снизу), как в Milanote: значок тянут на доску или
 * в колонку, нажатие кладёт элемент в центр экрана. Внизу — корзина: бросить карточку —
 * удалить, нажать — вернуть удалённое.
 */
export function ElementPalette({
  model,
  controls,
  pickers,
  onMore,
  collapsed,
  onToggle,
}: {
  readonly model: BoardModel;
  readonly controls: CameraControls;
  readonly pickers: AddPickers;
  /** «Ещё»: меню со всеми видами элементов. */
  readonly onMore: (anchor: DOMRect) => void;
  readonly collapsed: boolean;
  readonly onToggle: () => void;
}) {
  const { ghost, handlers } = usePaletteDrag(model, controls, pickers);
  const trashRef = useRef<HTMLButtonElement>(null);
  const overTrash = useTrashDrop(model, controls, trashRef);
  const [trashOpen, setTrashOpen] = useState(false);
  const button = (tool: PaletteTool) => (
    <PaletteButton
      key={tool.id}
      icon={tool.icon}
      label={tool.label}
      accent={tool.id === 'board'}
      title={t('board.palette.dragHint')}
      {...handlers(tool)}
    />
  );
  return (
    <nav
      className={cx(styles.palette, collapsed && styles.collapsed)}
      aria-label={t('board.palette.title')}
    >
      <div className={styles.tools}>
        {CARD_TOOLS.map(button)}
        <DrawButton model={model} />
        <PaletteButton
          icon="more"
          className={styles.desktopMore}
          label="board.palette.more"
          aria-haspopup="menu"
          onClick={(event) => {
            onMore(event.currentTarget.getBoundingClientRect());
          }}
        />
        <span className={styles.separator} />
        {FILE_TOOLS.map(button)}
        <PaletteButton
          ref={trashRef}
          icon="trash"
          label="board.palette.trash"
          className={cx(styles.trash, overTrash && styles.trashOver)}
          title={t('board.trash.dropHint')}
          onClick={() => {
            setTrashOpen(true);
          }}
        />
      </div>
      <PaletteButton
        icon="more"
        className={styles.mobileMore}
        label="board.palette.more"
        aria-haspopup="menu"
        onClick={(event) => {
          onMore(event.currentTarget.getBoundingClientRect());
        }}
      />
      <button
        type="button"
        className={styles.toggle}
        aria-label={t(collapsed ? 'board.palette.show' : 'board.palette.hide')}
        aria-expanded={!collapsed}
        onClick={onToggle}
      >
        <Icon name={collapsed ? 'plus' : 'chevronDown'} />
      </button>
      {ghost !== null && <Ghost ghost={ghost} />}
      {trashOpen && (
        <TrashDialog
          model={model}
          onClose={() => {
            setTrashOpen(false);
          }}
        />
      )}
    </nav>
  );
}
