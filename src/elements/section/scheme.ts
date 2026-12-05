import { z } from 'zod';
import {
  MIND_MAP_LEVEL_GAP,
  branchOf,
  buildMindMapForest,
  layoutMindMap,
  type ElementId,
  type MindMapForest,
  type MindMapInput,
} from '../../core';

/**
 * Схема секции (ADR 0018): дерево мыслей, корень — сама секция. Узлы хранятся записями по id,
 * как задачи: правки с двух устройств сливаются по узлу. parentId null — ветка от корня.
 */
export const SchemeNodeSchema = z.object({
  text: z.string().max(500),
  parentId: z.string().nullable(),
  order: z.number(),
  removed: z.boolean().optional(),
});
export const SchemeSchema = z.record(z.string(), SchemeNodeSchema);
export type SchemeNode = z.infer<typeof SchemeNodeSchema>;
export type Scheme = Readonly<Record<string, SchemeNode>>;

/** Корень схемы — секция; у узлов данных такого id нет (там nanoid-подобные ключи). */
export const SCHEME_ROOT = 'root';
export const SCHEME_NODE_HEIGHT = 36;
const CHAR_WIDTH = 7.5;
const NODE_PADDING = 32;
const MIN_WIDTH = 80;
const MAX_WIDTH = 220;

export interface PlacedNode {
  readonly id: string;
  readonly text: string;
  readonly parentId: string | null;
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

export interface SchemeLayout {
  readonly nodes: readonly PlacedNode[];
  readonly width: number;
  readonly height: number;
}

/** Ширина узла по длине текста: схема раскладывается одинаково на всех устройствах. */
export const nodeWidth = (text: string): number =>
  Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, NODE_PADDING + text.length * CHAR_WIDTH));

const link = (parentId: string | null, order: number) => ({
  parentId: parentId as ElementId | null, // дереву id нужен лишь как строка-ключ
  order,
  collapsed: false,
  offset: null,
  direction: 'right' as const, // литерал направления раскладки
});

export function schemeForest(scheme: Scheme): MindMapForest {
  const inputs: MindMapInput[] = [{ id: SCHEME_ROOT, deletedAt: null, tree: link(null, 0) }];
  for (const [id, node] of Object.entries(scheme)) {
    // Родителя нет в данных (битая запись) — мысль не теряется, а висит на корне.
    const parentId =
      node.parentId !== null && node.parentId in scheme ? node.parentId : SCHEME_ROOT;
    inputs.push({
      id,
      deletedAt: node.removed === true ? 0 : null,
      tree: link(parentId, node.order),
    });
  }
  return buildMindMapForest(inputs);
}

/** Позиции узлов от корня (0, 0) вправо; затем сдвиг, чтобы всё было в положительных координатах. */
export function layoutScheme(scheme: Scheme, rootText: string): SchemeLayout {
  const forest = schemeForest(scheme);
  const textOf = (id: string) => (id === SCHEME_ROOT ? rootText : (scheme[id]?.text ?? ''));
  const positions = layoutMindMap(forest, SCHEME_ROOT, (id) =>
    forest.nodes.has(id)
      ? { x: 0, y: 0, width: nodeWidth(textOf(id)), height: SCHEME_NODE_HEIGHT }
      : undefined,
  );
  positions.set(SCHEME_ROOT, { x: 0, y: 0 });
  const placed = [...positions].map(([id, position]) => ({
    id,
    text: textOf(id),
    parentId: forest.nodes.get(id)?.parentId ?? null,
    ...position,
    width: nodeWidth(textOf(id)),
  }));
  const top = Math.min(...placed.map((node) => node.y));
  const nodes = placed.map((node) => ({ ...node, y: node.y - top }));
  return {
    nodes,
    width: Math.max(...nodes.map((node) => node.x + node.width)) + MIND_MAP_LEVEL_GAP / 4,
    height: Math.max(...nodes.map((node) => node.y)) + SCHEME_NODE_HEIGHT,
  };
}

/** Порядок нового узла: после последнего ребёнка родителя. */
function orderAtEnd(forest: MindMapForest, scheme: Scheme, parentId: string): number {
  const last = forest.nodes.get(parentId)?.children.at(-1);
  return last === undefined ? 1 : (scheme[last]?.order ?? 0) + 1;
}

/** Правка data для нового узла: ребёнок `parentId` (корень — SCHEME_ROOT). */
export function addChildPatch(scheme: Scheme, parentId: string, id: string) {
  const order = orderAtEnd(schemeForest(scheme), scheme, parentId);
  const parent = parentId === SCHEME_ROOT ? null : parentId;
  return { scheme: { [id]: { text: '', parentId: parent, order } } };
}

/** Новый узел рядом с `siblingId` — у того же родителя, сразу после него. */
export function addSiblingPatch(scheme: Scheme, siblingId: string, id: string) {
  const forest = schemeForest(scheme);
  const parentId = forest.nodes.get(siblingId)?.parentId ?? SCHEME_ROOT;
  const siblings = forest.nodes.get(parentId)?.children ?? [];
  const next = siblings[siblings.indexOf(siblingId) + 1];
  const order = scheme[siblingId]?.order ?? 0;
  const nextOrder = next === undefined ? order + 2 : (scheme[next]?.order ?? order + 2);
  const parent = parentId === SCHEME_ROOT ? null : parentId;
  return { scheme: { [id]: { text: '', parentId: parent, order: (order + nextOrder) / 2 } } };
}

/** Удалить узел вместе с веткой: метка removed на каждом, чтобы удаление слилось с другим устройством. */
export function removeBranchPatch(scheme: Scheme, id: string) {
  if (id === SCHEME_ROOT) return { scheme: {} };
  const ids = branchOf(schemeForest(scheme), id);
  return { scheme: Object.fromEntries(ids.map((node) => [node, { removed: true }])) };
}

/** Живые узлы схемы, без корня: для поиска, Markdown и счёта. */
export function liveSchemeTexts(scheme: Scheme | undefined): string[] {
  if (scheme === undefined) return [];
  const forest = schemeForest(scheme);
  return branchOf(forest, SCHEME_ROOT)
    .slice(1)
    .map((id) => scheme[id]?.text.trim() ?? '')
    .filter((text) => text !== '');
}

/** Схема Markdown-списком с отступами: ветки как в майнд-карте. */
export function schemeMarkdownLines(scheme: Scheme | undefined, escape: (text: string) => string) {
  if (scheme === undefined) return [];
  const forest = schemeForest(scheme);
  const lines: string[] = [];
  const walk = (id: string, depth: number): void => {
    for (const child of forest.nodes.get(id)?.children ?? []) {
      const text = scheme[child]?.text.trim() ?? '';
      if (text !== '') lines.push(`${'  '.repeat(depth)}- ${escape(text)}`);
      walk(child, text === '' ? depth : depth + 1);
    }
  };
  walk(SCHEME_ROOT, 0);
  return lines;
}
