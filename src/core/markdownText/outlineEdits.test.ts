import { describe, expect, it } from 'vitest';
import type { TextChange } from './frontmatter';
import {
  addChildChange,
  addSiblingChange,
  addedNodeStart,
  removeNodeChange,
  renameNodeChange,
} from './outlineEdits';
import { outlineTree, type OutlineNode } from './outlineTree';

const apply = (text: string, change: TextChange | null) =>
  change === null ? text : text.slice(0, change.from) + change.insert + text.slice(change.to);

function tree(text: string): OutlineNode {
  const root = outlineTree(text, { from: 0, to: text.length }, 'Сюжет');
  if (root === null) throw new Error('нет дерева');
  return root;
}

const TEXT = '- Побег ^b1\n  - Вентиляция\n  - Охранник\n    - Деньги\nХвост';
/** Корень-заголовок: ветку рядом и удаление интерфейс у него не предлагает. */
const SECTION = '## Раздел\n- a';

describe('правки майнд-карты', () => {
  it('переименование меняет только текст узла (метка блока остаётся)', () => {
    expect(apply(TEXT, renameNodeChange(tree(TEXT), 'Бегство\nночью'))).toBe(
      '- Бегство ночью ^b1\n  - Вентиляция\n  - Охранник\n    - Деньги\nХвост',
    );
  });

  it('ветка внутри — последней среди детей; у листа — с новым отступом', () => {
    const root = tree(TEXT);
    expect(apply(TEXT, addChildChange(root, 'Подкоп'))).toBe(
      '- Побег ^b1\n  - Вентиляция\n  - Охранник\n    - Деньги\n  - Подкоп\nХвост',
    );
    const leaf = root.children[0];
    if (leaf === undefined) throw new Error('нет ветки');
    const change = addChildChange(leaf, 'Решётка');
    const next = apply(TEXT, change);
    expect(next).toContain('  - Вентиляция\n    - Решётка\n  - Охранник');
    expect(next.slice(addedNodeStart(change)).startsWith('    - Решётка')).toBe(true);
  });

  it('ветка рядом — после узла со всеми детьми; у корня нельзя', () => {
    const guard = tree(TEXT).children[1];
    if (guard === undefined) throw new Error('нет ветки');
    expect(apply(TEXT, addSiblingChange(guard, 'Окно'))).toContain('    - Деньги\n  - Окно\nХвост');
    expect(addSiblingChange(tree(SECTION), 'x')).toBeNull();
  });

  it('удаление убирает ветку с детьми; корень не удаляется', () => {
    const guard = tree(TEXT).children[1];
    if (guard === undefined) throw new Error('нет ветки');
    expect(apply(TEXT, removeNodeChange(TEXT, guard))).toBe('- Побег ^b1\n  - Вентиляция\nХвост');
    expect(removeNodeChange(SECTION, tree(SECTION))).toBeNull();
  });

  it('у заголовка новая ветка — пункт верхнего уровня', () => {
    const section = '## Варианты\n- Один';
    expect(apply(section, addChildChange(tree(section), 'Два'))).toBe('## Варианты\n- Один\n- Два');
    const empty = '## Пусто\n- x';
    expect(apply(empty, addChildChange(tree(empty), 'y'))).toBe('## Пусто\n- x\n- y');
  });
});
