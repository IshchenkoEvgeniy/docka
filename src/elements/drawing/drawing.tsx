import { useSyncExternalStore } from 'react';
import { t } from '../../i18n';
import { inkColor } from '../../ui';
import { defineElement } from '../defineElement';
import { useElementRuntime, type DrawingPreview } from '../runtime';
import type { ElementViewProps } from '../types';
import { pathData, visibleRuns } from './geometry';
import { DrawingDataSchema, type DrawingData } from './schema';
import { DRAWING_TYPE } from './strokes';
import styles from './Drawing.module.css';

const noPreview = () => null;
const noSubscribe = () => () => undefined;

/** Участки, которые стирает идущий проход ластика: рисунок показывает их сразу. */
function usePendingErase(preview: DrawingPreview | undefined, elementId: string) {
  return useSyncExternalStore(
    preview?.subscribe ?? noSubscribe,
    preview === undefined ? noPreview : () => preview.get(elementId),
  );
}

function DrawingView({ element, data }: ElementViewProps<DrawingData>) {
  const runtime = useElementRuntime();
  const pending = usePendingErase(runtime.drawingPreview, element.id);
  const { frame } = data;
  const strokes = Object.entries(data.strokes).sort(
    ([leftId, left], [rightId, right]) => left.order - right.order || (leftId < rightId ? -1 : 1),
  );
  return (
    <svg
      className={styles.drawing}
      viewBox={`${String(frame.x)} ${String(frame.y)} ${String(frame.width)} ${String(frame.height)}`}
      preserveAspectRatio="none"
      aria-label={t('elementTypes.drawing')}
      role="img"
    >
      {strokes.map(([id, stroke]) =>
        visibleRuns(stroke, pending?.[id] ?? []).map((run) => (
          <path
            key={`${id}:${String(run[0])}`}
            d={pathData(stroke.points, run)}
            stroke={inkColor(stroke.color)}
            strokeWidth={stroke.width}
          />
        )),
      )}
    </svg>
  );
}

export const drawing = defineElement<DrawingData>({
  type: DRAWING_TYPE,
  label: () => t('elementTypes.drawing'),
  dataSchema: DrawingDataSchema,
  defaultSize: { width: 200, height: 200 },
  minSize: { width: 8, height: 8 },
  resize: 'both',
  richText: false,
  activate: null,
  createData: () => ({ frame: { x: 0, y: 0, width: 200, height: 200 }, strokes: {} }),
  View: DrawingView,
  toPlainText: () => '',
  toMarkdown: () => '',
});
