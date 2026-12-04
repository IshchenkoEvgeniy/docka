import { useRef } from 'react';
import { t } from '../../../i18n';
import { cx } from '../../../ui';
import styles from './DocumentPanelDivider.module.css';

interface DocumentPanelDividerProps {
  readonly panel: 'left' | 'right';
  readonly width: number;
  readonly onResize: (width: number) => void;
}

const limits = {
  left: { min: 224, fraction: 0.33, direction: 1 },
  right: { min: 200, fraction: 0.4, direction: -1 },
} as const;
const maximum = 420;

export function DocumentPanelDivider({ panel, width, onResize }: DocumentPanelDividerProps) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const { min, fraction, direction } = limits[panel];
  const label = t(`documents.resizePanel.${panel}`);
  const currentWidth = (handle: HTMLElement) => {
    const sidebar = panel === 'left' ? handle.previousElementSibling : handle.nextElementSibling;
    return sidebar?.getBoundingClientRect().width ?? width;
  };
  const availableWidth = (handle: HTMLElement) => {
    const available = (handle.parentElement?.clientWidth ?? window.innerWidth) * fraction;
    return Math.max(min, Math.min(maximum, Math.floor(available)));
  };
  const resize = (handle: HTMLElement, next: number) => {
    onResize(Math.max(min, Math.min(availableWidth(handle), Math.round(next))));
  };
  return (
    <div
      className={cx(styles.divider, panel === 'right' && styles.right)}
      role="separator"
      tabIndex={0}
      aria-label={label}
      title={label}
      aria-orientation="vertical"
      aria-valuemin={min}
      aria-valuemax={maximum}
      aria-valuenow={width}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        const handle = event.currentTarget;
        event.preventDefault();
        drag.current = { x: event.clientX, width: currentWidth(handle) };
        handle.setPointerCapture(event.pointerId);
        handle.setAttribute('data-dragging', '');
      }}
      onPointerMove={(event) => {
        if (drag.current === null || !event.currentTarget.hasPointerCapture(event.pointerId))
          return;
        resize(
          event.currentTarget,
          drag.current.width + (event.clientX - drag.current.x) * direction,
        );
      }}
      onLostPointerCapture={(event) => {
        drag.current = null;
        event.currentTarget.removeAttribute('data-dragging');
      }}
      onKeyDown={(event) => {
        const handle = event.currentTarget;
        switch (event.key) {
          case 'ArrowLeft':
          case 'ArrowRight': {
            const step = event.key === 'ArrowRight' ? 16 : -16;
            resize(handle, currentWidth(handle) + step * direction);
            break;
          }
          case 'Home':
            resize(handle, min);
            break;
          case 'End':
            resize(handle, availableWidth(handle));
            break;
          default:
            return;
        }
        event.preventDefault();
      }}
    />
  );
}
