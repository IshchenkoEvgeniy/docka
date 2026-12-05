import { describe, expect, it } from 'vitest';
import {
  SCHEME_NODE_HEIGHT,
  SCHEME_ROOT,
  SchemeSchema,
  addChildPatch,
  addSiblingPatch,
  layoutScheme,
  liveSchemeTexts,
  nodeWidth,
  removeBranchPatch,
  schemeMarkdownLines,
  type Scheme,
} from './scheme';

const scheme: Scheme = {
  a: { text: 'Свет', parentId: null, order: 1 },
  b: { text: 'Тени', parentId: 'a', order: 1 },
  c: { text: 'Окна', parentId: 'a', order: 2 },
  d: { text: 'Звук', parentId: null, order: 2 },
  x: { text: 'Удалено', parentId: null, order: 3, removed: true },
};

/** Как runtime.updateData: правка сливается с записью по узлам. */
function merge(base: Scheme, patch: { scheme: Record<string, object> }): Scheme {
  const merged = Object.fromEntries(
    Object.entries(patch.scheme).map(([id, changes]) => [id, { ...base[id], ...changes }]),
  );
  return { ...base, ...SchemeSchema.parse(merged) };
}

describe('схема секции', () => {
  it('раскладка: корень слева, ветки правее, без пересечений по вертикали', () => {
    const layout = layoutScheme(scheme, 'Отрисовка');
    const byId = new Map(layout.nodes.map((node) => [node.id, node]));
    expect([...byId.keys()].sort()).toEqual(['a', 'b', 'c', 'd', SCHEME_ROOT].sort());
    const root = byId.get(SCHEME_ROOT);
    const light = byId.get('a');
    const shadow = byId.get('b');
    const windows = byId.get('c');
    if (!root || !light || !shadow || !windows) throw new Error('нет узлов');
    expect(root.x).toBe(0);
    expect(light.x).toBeGreaterThan(root.x + root.width);
    expect(shadow.x).toBeGreaterThan(light.x + light.width);
    expect(Math.abs(windows.y - shadow.y)).toBeGreaterThanOrEqual(SCHEME_NODE_HEIGHT);
    expect(Math.min(...layout.nodes.map((node) => node.y))).toBe(0);
    expect(layout.height).toBeGreaterThanOrEqual(SCHEME_NODE_HEIGHT * 3);
  });

  it('пустая схема — только корень', () => {
    const layout = layoutScheme({}, 'Отрисовка');
    expect(layout.nodes.map((node) => node.id)).toEqual([SCHEME_ROOT]);
    expect(layout.width).toBeGreaterThanOrEqual(nodeWidth('Отрисовка'));
  });

  it('новые узлы: ветка — в конец детей, рядом — сразу после соседа', () => {
    const child = merge(scheme, addChildPatch(scheme, 'a', 'n1'));
    expect(child.n1).toMatchObject({ parentId: 'a', text: '' });
    expect(child.n1?.order).toBeGreaterThan(2);
    const top = merge(scheme, addChildPatch(scheme, SCHEME_ROOT, 'n2'));
    expect(top.n2?.parentId).toBeNull();
    const sibling = merge(scheme, addSiblingPatch(scheme, 'b', 'n3'));
    expect(sibling.n3?.parentId).toBe('a');
    expect(sibling.n3?.order).toBeGreaterThan(1);
    expect(sibling.n3?.order).toBeLessThan(2);
  });

  it('удаление снимает всю ветку меткой removed, корень не удаляется', () => {
    expect(Object.keys(removeBranchPatch(scheme, 'a').scheme).sort()).toEqual(['a', 'b', 'c']);
    expect(removeBranchPatch(scheme, SCHEME_ROOT).scheme).toEqual({});
    const after = merge(scheme, removeBranchPatch(scheme, 'a'));
    expect(after.b?.text).toBe('Тени');
    expect(liveSchemeTexts(after)).toEqual(['Звук']);
  });

  it('текст и Markdown: живые узлы в порядке дерева, вложенность отступом', () => {
    expect(liveSchemeTexts(scheme)).toEqual(['Свет', 'Звук', 'Тени', 'Окна']);
    expect(schemeMarkdownLines(scheme, (text) => text)).toEqual([
      '- Свет',
      '  - Тени',
      '  - Окна',
      '- Звук',
    ]);
    expect(schemeMarkdownLines(undefined, (text) => text)).toEqual([]);
  });

  it('потерянный родитель (удалён на другом устройстве) — узел висит на корне', () => {
    const orphan: Scheme = { o: { text: 'Сирота', parentId: 'нет', order: 1 } };
    const layout = layoutScheme(orphan, 'Отрисовка');
    expect(layout.nodes.find((node) => node.id === 'o')?.parentId).toBe(SCHEME_ROOT);
  });
});
