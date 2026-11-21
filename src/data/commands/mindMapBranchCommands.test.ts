import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  buildMindMapForest,
  createManualClock,
  createSequentialIdGenerator,
  type BoardCommand,
  type BoardId,
  type ElementId,
} from '../../core';
import { readElements } from '../projectDocument';
import { executeBoardCommand } from './boardCommands';
import { createUndoHistory } from './undo';

const BOARD = 'board-skills' as BoardId; // тестовая доска

/** Карта root → a (a1 → a1x), b, c. */
function setup() {
  const doc = new Y.Doc();
  const environment = { clock: createManualClock(100), ids: createSequentialIdGenerator('pc') };
  const run = (command: BoardCommand) => executeBoardCommand(doc, BOARD, command, environment);
  const must = (command: BoardCommand): ElementId => {
    const result = run(command);
    if (!result.ok) throw new Error(result.error);
    return (result.value.createdId ?? '') as ElementId; // id новой карточки
  };
  const placement = { x: 0, y: 0, width: 200, height: 40 };
  const child = (anchorId: ElementId) =>
    must({
      kind: 'addMindMapNode',
      anchorId,
      relation: 'child',
      element: { type: 'note', placement, data: {} },
    });
  const root = must({ kind: 'createElement', type: 'note', placement, data: {} });
  must({ kind: 'makeMindMapRoot', elementId: root });
  const a = child(root);
  const a1 = child(a);
  const a1x = child(a1);
  const b = child(root);
  const c = child(root);
  const forest = () => buildMindMapForest(readElements(doc).items);
  const y = (id: string) => readElements(doc).items.find((item) => item.id === id)?.y ?? NaN;
  return { doc, run, forest, y, ids: { root, a, a1, a1x, b, c } };
}

describe('ветки майнд-карты: порядок и сворачивание', () => {
  it('ветка поднимается и опускается среди соседних, раскладка следует за порядком', () => {
    const { run, forest, y, ids } = setup();
    expect(run({ kind: 'moveMindMapSibling', elementId: ids.c, step: -1 }).ok).toBe(true);
    expect(forest().nodes.get(ids.root)?.children).toEqual([ids.a, ids.c, ids.b]);
    expect(y(ids.c)).toBeLessThan(y(ids.b));
    expect(run({ kind: 'moveMindMapSibling', elementId: ids.c, step: -1 }).ok).toBe(true);
    expect(forest().nodes.get(ids.root)?.children).toEqual([ids.c, ids.a, ids.b]);
    expect(run({ kind: 'moveMindMapSibling', elementId: ids.a, step: 1 }).ok).toBe(true);
    expect(forest().nodes.get(ids.root)?.children).toEqual([ids.c, ids.b, ids.a]);
  });

  it('первую нельзя поднять, последнюю — опустить, корень не двигается', () => {
    const { run, ids } = setup();
    expect(run({ kind: 'moveMindMapSibling', elementId: ids.a, step: -1 }).ok).toBe(false);
    expect(run({ kind: 'moveMindMapSibling', elementId: ids.c, step: 1 }).ok).toBe(false);
    expect(run({ kind: 'moveMindMapSibling', elementId: ids.root, step: 1 }).ok).toBe(false);
  });

  it('свернуть вложенные: узел открыт, вложенные ветки свёрнуты; развернуть всё — одним шагом', () => {
    const { doc, run, forest, ids } = setup();
    expect(
      run({ kind: 'setMindMapBranchCollapsed', elementId: ids.root, collapsed: true }).ok,
    ).toBe(true);
    const collapsed = (id: string) => forest().nodes.get(id)?.link.collapsed;
    expect(collapsed(ids.root)).toBe(false);
    expect(collapsed(ids.a)).toBe(true);
    expect(collapsed(ids.a1)).toBe(true);
    expect(collapsed(ids.b)).toBe(false);

    const history = createUndoHistory(doc, ['elements', 'connections']);
    run({ kind: 'setMindMapCollapsed', elementId: ids.root, collapsed: true });
    run({ kind: 'setMindMapBranchCollapsed', elementId: ids.root, collapsed: false });
    expect([ids.root, ids.a, ids.a1].map(collapsed)).toEqual([false, false, false]);
    history.undo();
    expect([ids.root, ids.a, ids.a1].map(collapsed)).toEqual([true, true, true]);
  });

  it('показать узел: разворачиваются только свёрнутые предки', () => {
    const { run, forest, ids } = setup();
    run({ kind: 'setMindMapBranchCollapsed', elementId: ids.root, collapsed: true });
    run({ kind: 'setMindMapCollapsed', elementId: ids.root, collapsed: true });
    expect(run({ kind: 'revealMindMapNode', elementId: ids.a1x }).ok).toBe(true);
    const collapsed = (id: string) => forest().nodes.get(id)?.link.collapsed;
    expect([ids.root, ids.a, ids.a1].map(collapsed)).toEqual([false, false, false]);
    expect(collapsed(ids.b)).toBe(false);
  });
});

describe('рамки-арки (ADR 0013)', () => {
  it('арка вокруг соседних веток: раскладка раздвигает место под рамку и название', () => {
    const { run, forest, y, ids } = setup();
    const gapBefore = y(ids.b) - y(ids.a1x);
    expect(run({ kind: 'setMindMapArc', elementIds: [ids.b, ids.c], title: ' Акт 2 ' }).ok).toBe(
      true,
    );
    const arcB = forest().nodes.get(ids.b)?.link.arc;
    expect(arcB?.title).toBe('Акт 2');
    expect(forest().nodes.get(ids.c)?.link.arc).toEqual(arcB);
    expect(forest().nodes.get(ids.a)?.link.arc ?? null).toBeNull();
    expect(y(ids.b) - y(ids.a1x)).toBeGreaterThan(gapBefore);
  });

  it('переименование и удаление — у всей группы одним шагом отмены', () => {
    const { doc, run, forest, ids } = setup();
    run({ kind: 'setMindMapArc', elementIds: [ids.a, ids.b], title: 'Акт 1' });
    const history = createUndoHistory(doc, ['elements', 'connections']);
    expect(run({ kind: 'renameMindMapArc', elementId: ids.b, title: 'Пролог' }).ok).toBe(true);
    expect([ids.a, ids.b].map((id) => forest().nodes.get(id)?.link.arc?.title)).toEqual([
      'Пролог',
      'Пролог',
    ]);
    expect(run({ kind: 'removeMindMapArc', elementId: ids.a }).ok).toBe(true);
    expect([ids.a, ids.b].map((id) => forest().nodes.get(id)?.link.arc ?? null)).toEqual([
      null,
      null,
    ]);
    history.undo();
    expect(forest().nodes.get(ids.b)?.link.arc?.title).toBe('Пролог');
  });

  it('корень и ветки разных родителей в одну арку не входят; без арки — нечего переименовать', () => {
    const { run, ids } = setup();
    expect(run({ kind: 'setMindMapArc', elementIds: [ids.root], title: 'x' }).ok).toBe(false);
    expect(run({ kind: 'setMindMapArc', elementIds: [ids.a1, ids.b], title: 'x' }).ok).toBe(false);
    expect(run({ kind: 'setMindMapArc', elementIds: [], title: 'x' }).ok).toBe(false);
    expect(run({ kind: 'renameMindMapArc', elementId: ids.c, title: 'x' }).ok).toBe(false);
  });
});
