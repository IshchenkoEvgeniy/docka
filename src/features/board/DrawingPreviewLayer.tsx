import { useStore } from 'zustand';
import { inkColor } from '../../ui';
import { PEN_WIDTH_PX } from './drawingState';
import type { BoardModel } from './model';
import styles from './Drawing.module.css';

/** Штрих под пальцем до отпускания: в Yjs он пишется одной командой в конце (CLAUDE.md). */
export function DrawingPreviewLayer({ model }: { readonly model: BoardModel }) {
  const stroke = useStore(model.drawing, (state) => state.stroke);
  const color = useStore(model.drawing, (state) => state.color);
  const width = useStore(model.drawing, (state) => state.width);
  if (stroke === null || stroke.length === 0) return null;
  const path = stroke
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${String(point.x)} ${String(point.y)}`)
    .join('');
  const single = stroke.length === 1 ? `L${String(stroke[0]?.x)} ${String(stroke[0]?.y)}` : '';
  return (
    <svg className={styles.preview} aria-hidden="true" data-drawing-preview="">
      <path
        d={path + single}
        stroke={inkColor(color)}
        // Толщина задана на экране: в мире она делится на масштаб камеры.
        style={{ strokeWidth: `calc(${String(PEN_WIDTH_PX[width])}px / var(--canvas-zoom, 1))` }}
      />
    </svg>
  );
}
