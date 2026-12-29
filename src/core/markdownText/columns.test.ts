import { describe, expect, it } from 'vitest';
import { addCardChange, blockColumns, moveCardChanges } from './columns';
import type { TextChange } from './frontmatter';

/** Правки по порядку (каждая — в координатах текста после предыдущих, от конца к началу). */
const applyAll = (text: string, changes: readonly TextChange[]) =>
  changes.reduce(
    (result, change) => result.slice(0, change.from) + change.insert + result.slice(change.to),
    text,
  );
const whole = (text: string) => ({ from: 0, to: text.length });
const titles = (text: string) =>
  blockColumns(text, whole(text))?.map((column) => [
    column.title,
    column.cards.map((card) => card.text),
  ]);

const SECTION = '## Задачи\n### Надо\n- Пролог\n- Диалог\n  - реплика\n### Готово\n- Карта';
const LIST = '- Надо\n  - Пролог\n- Готово';

describe('вид «колонки»', () => {
  it('подзаголовки раздела — колонки, пункты под ними — карточки', () => {
    expect(titles(SECTION)).toEqual([
      ['Надо', ['Пролог', 'Диалог']],
      ['Готово', ['Карта']],
    ]);
  });

  it('список: пункты верхнего уровня — колонки, вложенные — карточки', () => {
    expect(titles(LIST)).toEqual([
      ['Надо', ['Пролог']],
      ['Готово', []],
    ]);
    expect(blockColumns('абзац', whole('абзац'))).toBeNull();
  });

  it('перенос карточки со вложенными в другую колонку', () => {
    const columns = blockColumns(SECTION, whole(SECTION));
    const card = columns?.[0]?.cards[1];
    const target = columns?.[1];
    if (card === undefined || target === undefined) throw new Error('нет колонок');
    expect(applyAll(SECTION, moveCardChanges(SECTION, card, target))).toBe(
      '## Задачи\n### Надо\n- Пролог\n### Готово\n- Карта\n- Диалог\n  - реплика',
    );
  });

  it('перенос в пустую колонку списка — с отступом под её пунктом; назад — без потерь', () => {
    const columns = blockColumns(LIST, whole(LIST));
    const card = columns?.[0]?.cards[0];
    const target = columns?.[1];
    if (card === undefined || target === undefined) throw new Error('нет колонок');
    const moved = applyAll(LIST, moveCardChanges(LIST, card, target));
    expect(moved).toBe('- Надо\n- Готово\n  - Пролог');
    const back = blockColumns(moved, whole(moved));
    const card2 = back?.[1]?.cards[0];
    const first = back?.[0];
    if (card2 === undefined || first === undefined) throw new Error('нет колонок');
    expect(applyAll(moved, moveCardChanges(moved, card2, first))).toBe(
      '- Надо\n  - Пролог\n- Готово',
    );
  });

  it('новая карточка — в конце колонки', () => {
    const column = blockColumns(LIST, whole(LIST))?.[1];
    if (column === undefined) throw new Error('нет колонки');
    expect(applyAll(LIST, [addCardChange(column, 'Финал')])).toBe(
      '- Надо\n  - Пролог\n- Готово\n  - Финал',
    );
  });

  it('«#» внутри кода — не подзаголовок', () => {
    const text = '# Раздел\n## Один\n- а\n```\n## код\n```\n## Два\n- б';
    expect(blockColumns(text, { from: 0, to: text.length })?.map((item) => item.title)).toEqual([
      'Один',
      'Два',
    ]);
  });
});
