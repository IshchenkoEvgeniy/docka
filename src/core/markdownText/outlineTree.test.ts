import { describe, expect, it } from 'vitest';
import { outlineTree, type OutlineNode } from './outlineTree';

const whole = (text: string) => ({ from: 0, to: text.length });

/** Дерево строками «  текст» с отступом по уровню — проще сравнивать. */
function lines(node: OutlineNode | null, depth = 0): string[] {
  if (node === null) return [];
  return [
    `${'  '.repeat(depth)}${node.text}`,
    ...node.children.flatMap((child) => lines(child, depth + 1)),
  ];
}

describe('дерево списка для майнд-карты', () => {
  it('единственный пункт верхнего уровня — корень, вложенность по отступам', () => {
    const text =
      '- Побег ^b1\n  - Через вентиляцию\n  - Подкупить охранника\n    - [ ] Нужны деньги';
    expect(lines(outlineTree(text, whole(text), 'Сюжет'))).toEqual([
      'Побег',
      '  Через вентиляцию',
      '  Подкупить охранника',
      '    Нужны деньги',
    ]);
  });

  it('заголовок раздела — корень; несколько пунктов без заголовка — под названием документа', () => {
    const section = '## Варианты\nвступление\n- Один\n- Два\n  - Два-а';
    expect(lines(outlineTree(section, whole(section), 'Сюжет'))).toEqual([
      'Варианты',
      '  Один',
      '  Два',
      '    Два-а',
    ]);
    const list = '1. Акт\n2. Финал';
    const tree = outlineTree(list, whole(list), 'Сюжет');
    expect(lines(tree)).toEqual(['Сюжет', '  Акт', '  Финал']);
    expect(tree?.kind).toBe('virtual');
  });

  it('позиции текста пункта и конец ветки со вложенными', () => {
    const text = '- Побег\n  - Вентиляция\n- Финал';
    const tree = outlineTree(text, whole(text), 'Сюжет');
    const first = tree?.children[0];
    expect(text.slice(first?.textFrom, first?.textTo)).toBe('Побег');
    expect(text.slice(first?.from, first?.end)).toBe('- Побег\n  - Вентиляция');
  });

  it('в блоке без пунктов дерева нет', () => {
    expect(outlineTree('просто абзац', whole('просто абзац'), 'Сюжет')).toBeNull();
  });

  it('строки кода — не пункты; продолжение пункта входит в его границы', () => {
    const text = '- Один\n  продолжение\n```\n- код\n```\n- Два';
    const tree = outlineTree(text, whole(text), 'Сюжет');
    expect(lines(tree)).toEqual(['Сюжет', '  Один', '  Два']);
    const first = tree?.children[0];
    expect(text.slice(0, first?.end)).toBe('- Один\n  продолжение');
  });
});
