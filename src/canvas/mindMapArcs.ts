import {
  MIND_MAP_ARC_LABEL,
  MIND_MAP_ARC_PADDING,
  branchOf,
  buildMindMapForest,
  type BoardElement,
  type ColorName,
  type MindMapForest,
} from '../core';
import type { Rect } from './geometry';

/** Скругление и место названия рамки — в мировых единицах; одинаково на доске и в PNG. */
export const MIND_MAP_ARC_FRAME = { radius: 14, titleInset: 14, titleBaseline: 26 } as const;

/** Рамка арки на холсте (ADR 0013): охват веток с полем и местом под название сверху. */
export interface MindMapArcFrame {
  /** Группа и первый узел отрезка: отрезков одной группы может быть несколько. */
  readonly key: string;
  readonly rect: Rect;
  /** Название — только у первого отрезка группы. */
  readonly title: string | null;
  readonly color: ColorName;
}

/** Охват узла и его видимых потомков. */
function branchRect(
  forest: MindMapForest,
  id: string,
  rectOf: (id: string) => Rect | null,
): Rect | null {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const member of branchOf(forest, id)) {
    const rect = rectOf(member);
    if (rect === null) continue;
    left = Math.min(left, rect.x);
    top = Math.min(top, rect.y);
    right = Math.max(right, rect.x + rect.width);
    bottom = Math.max(bottom, rect.y + rect.height);
  }
  return left === Infinity ? null : { x: left, y: top, width: right - left, height: bottom - top };
}

const union = (a: Rect, b: Rect): Rect => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
};

/** Отрезки подряд идущих братьев одной группы (и одной стороны у корня «в обе стороны»). */
function runsOf(forest: MindMapForest, children: readonly string[]): string[][] {
  const runs: string[][] = [];
  let current: string[] = [];
  let key: string | null = null;
  for (const child of children) {
    const link = forest.nodes.get(child)?.link;
    const group = link?.arc?.group ?? null;
    const next = group === null ? null : `${group}/${link?.side ?? ''}`;
    if (next !== key && current.length > 0) {
      if (key !== null) runs.push(current);
      current = [];
    }
    key = next;
    current.push(child);
  }
  if (key !== null && current.length > 0) runs.push(current);
  return runs;
}

/**
 * Рамки арок по видимым элементам: свёрнутые ветки и их арки в снимке отсутствуют.
 * rectOf даёт рамку элемента с учётом перетаскивания.
 */
export function mindMapArcFrames(
  elements: ReadonlyMap<string, BoardElement>,
  rectOf: (id: string) => Rect | null = (id) => elements.get(id) ?? null,
): MindMapArcFrame[] {
  const forest = buildMindMapForest(elements.values());
  const titled = new Set<string>();
  const frames: MindMapArcFrame[] = [];
  for (const node of forest.nodes.values()) {
    if (node.link.collapsed) continue;
    for (const run of runsOf(forest, node.children)) {
      const [first] = run;
      const arc = first === undefined ? undefined : forest.nodes.get(first)?.link.arc;
      if (first === undefined || arc === undefined || arc === null) continue;
      const rect = run
        .map((id) => branchRect(forest, id, rectOf))
        .reduce<Rect | null>(
          (sum, item) => (item === null ? sum : sum === null ? item : union(sum, item)),
          null,
        );
      if (rect === null) continue;
      const title = titled.has(arc.group) ? null : arc.title;
      titled.add(arc.group);
      frames.push({
        key: `${arc.group}/${first}`,
        rect: {
          x: rect.x - MIND_MAP_ARC_PADDING,
          y: rect.y - MIND_MAP_ARC_PADDING - MIND_MAP_ARC_LABEL,
          width: rect.width + MIND_MAP_ARC_PADDING * 2,
          height: rect.height + MIND_MAP_ARC_PADDING * 2 + MIND_MAP_ARC_LABEL,
        },
        title,
        color: elements.get(first)?.color ?? 'default',
      });
    }
  }
  return frames;
}
