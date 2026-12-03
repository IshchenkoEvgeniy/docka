import { useStore } from 'zustand';
import { t } from '../../i18n';
import { Button, ColorPalette, Icon, Segmented, inkColor } from '../../ui';
import { palette } from './BoardDialogs';
import { PEN_WIDTHS, type PenWidth } from './drawingState';
import { stopDrawing, toggleDrawMode } from './drawingTool';
import type { BoardModel } from './model';
import styles from './Drawing.module.css';

const COLORS = palette(inkColor);

/** Панель карандаша: карандаш или ластик, цвет, толщина, «Готово» (ADR 0015). */
export function DrawingToolbar({ model }: { readonly model: BoardModel }) {
  const mode = useStore(model.drawing, (state) => state.mode);
  const color = useStore(model.drawing, (state) => state.color);
  const width = useStore(model.drawing, (state) => state.width);
  if (mode === null) return null;
  return (
    <div className={styles.toolbar} role="toolbar" aria-label={t('board.drawing.title')}>
      <Button
        className={styles.tool}
        pressed={mode === 'pen'}
        aria-label={t('board.drawing.pen')}
        title={t('board.drawing.pen')}
        onClick={() => {
          if (mode !== 'pen') toggleDrawMode(model, 'pen');
        }}
      >
        <Icon name="pen" />
      </Button>
      <Button
        className={styles.tool}
        pressed={mode === 'eraser'}
        aria-label={t('board.drawing.eraser')}
        title={t('board.drawing.eraser')}
        onClick={() => {
          if (mode !== 'eraser') toggleDrawMode(model, 'eraser');
        }}
      >
        <Icon name="eraser" />
      </Button>
      <div className={styles.colors}>
        <ColorPalette
          colors={COLORS}
          value={color}
          onPick={(next) => {
            model.drawing.setState({ color: next, mode: 'pen' });
          }}
        />
      </div>
      <Segmented<PenWidth>
        label={t('board.drawing.width')}
        value={width}
        onChange={(next) => {
          model.drawing.setState({ width: next, mode: 'pen' });
        }}
        options={PEN_WIDTHS.map((value) => ({ value, label: t(`board.drawing.widths.${value}`) }))}
      />
      <Button
        variant="primary"
        className={styles.tool}
        onClick={() => {
          stopDrawing(model);
        }}
      >
        {t('board.drawing.done')}
      </Button>
    </div>
  );
}
