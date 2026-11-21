import {
  arrowHead,
  connectorGeometry,
  MIND_MAP_ARC_FRAME,
  mindMapArcFrames,
  mindMapBranches,
  type Point,
} from '../../canvas';
import type { Connection } from '../../core';
import { inkColor } from '../../ui';
import { exportEnd, type ExportPlan } from './plan';
import styles from './Export.module.css';

function Marker({
  kind,
  tip,
  angle,
}: {
  kind: Connection['endMarker'];
  tip: Point;
  angle: number;
}) {
  if (kind === 'arrow') return <path className={styles.head} d={arrowHead(tip, angle, 12)} />;
  if (kind === 'dot') return <circle className={styles.head} cx={tip.x} cy={tip.y} r={4} />;
  return null;
}

export function ExportConnections({ plan }: { readonly plan: ExportPlan }) {
  const lines = plan.connections.flatMap((connection) => {
    const from = exportEnd(plan.geometryElements, connection.from);
    const to = exportEnd(plan.geometryElements, connection.to);
    if (from === null || to === null) return [];
    return [{ connection, geometry: connectorGeometry(from, to, connection.lineStyle) }];
  });
  const branches = mindMapBranches(plan.elements);
  const arcs = mindMapArcFrames(plan.elements);
  return (
    <>
      <svg className={styles.lines} aria-hidden="true">
        {arcs.map((arc) => (
          <g key={`arc-${arc.key}`}>
            <rect
              className={styles.arc}
              x={arc.rect.x}
              y={arc.rect.y}
              width={arc.rect.width}
              height={arc.rect.height}
              rx={MIND_MAP_ARC_FRAME.radius}
              // Цвет — прямо на рамке: снимок сцены переносит вычисленные стили каждого узла.
              style={{
                stroke: inkColor(arc.color),
                fill: `color-mix(in srgb, ${inkColor(arc.color)} 7%, transparent)`,
              }}
            />
            {arc.title !== null && arc.title !== '' && (
              <text
                className={styles.arcTitle}
                x={arc.rect.x + MIND_MAP_ARC_FRAME.titleInset}
                y={arc.rect.y + MIND_MAP_ARC_FRAME.titleBaseline}
                style={{ fill: inkColor(arc.color) }}
              >
                {arc.title}
              </text>
            )}
          </g>
        ))}
        {branches.map((branch) => (
          <path
            key={`branch-${branch.childId}`}
            d={branch.path}
            // Обводка — прямо на линии: снимок сцены переносит вычисленные стили каждого узла.
            style={{ stroke: inkColor(branch.color) }}
          />
        ))}
        {lines.map(({ connection, geometry }) => (
          <g key={connection.id} style={{ color: inkColor(connection.color) }}>
            <path d={geometry.path} />
            <Marker
              kind={connection.startMarker}
              tip={geometry.start}
              angle={geometry.startAngle}
            />
            <Marker kind={connection.endMarker} tip={geometry.end} angle={geometry.endAngle} />
          </g>
        ))}
      </svg>
      {lines
        .filter(({ connection }) => connection.label !== '')
        .map(({ connection, geometry }) => (
          <div
            key={connection.id}
            data-export-bounds=""
            className={styles.label}
            style={{ left: geometry.middle.x, top: geometry.middle.y }}
          >
            {connection.label}
          </div>
        ))}
    </>
  );
}
