import { describe, expect, it } from 'vitest';
import { blockAt, blockIdFrom, ensureBlockMarker, findBlock } from './blocks';

const TEXT = [
  '# Акт 1',
  'вступление',
  '',
  '## Задачи ^tasks',
  '- [ ] Пролог',
  '- [x] Диалог',
  '',
  '| a | b |',
  '| - | - |',
  '| 1 | 2 |',
  '^table1',
  '',
  'Абзац про таверну ^para',
  '',
  '## Дальше',
  'хвост',
].join('\n');

const slice = (range: { from: number; to: number } | null) =>
  range === null ? null : TEXT.slice(range.from, range.to);

describe('блоки документа', () => {
  it('метка у заголовка — его раздел до следующего заголовка того же уровня', () => {
    expect(slice(findBlock(TEXT, 'tasks'))).toBe(
      '## Задачи ^tasks\n- [ ] Пролог\n- [x] Диалог\n\n| a | b |\n| - | - |\n| 1 | 2 |\n^table1\n\nАбзац про таверну ^para\n',
    );
  });

  it('метка отдельной строкой — блок перед ней; метка в абзаце — сам абзац', () => {
    expect(slice(findBlock(TEXT, 'table1'))).toBe('| a | b |\n| - | - |\n| 1 | 2 |');
    expect(slice(findBlock(TEXT, 'para'))).toBe('Абзац про таверну ^para');
    expect(findBlock(TEXT, 'нет')).toBeNull();
  });

  it('блок под курсором: список целиком, абзац', () => {
    const list = '- один\n- два\n\nабзац';
    expect(blockAt(list, list.indexOf('два'))).toEqual({ from: 0, to: '- один\n- два'.length });
    expect(blockAt(list, list.indexOf('абзац'))).toEqual({
      from: list.indexOf('абзац'),
      to: list.length,
    });
  });

  it('новая метка дописывается в первую строку, у таблицы — отдельной строкой', () => {
    const list = '- один\n- два';
    expect(ensureBlockMarker(list, 8, 'b1')).toEqual({
      blockId: 'b1',
      change: { from: 6, to: 6, insert: ' ^b1' },
    });
    const table = '| a |\n| - |\n| 1 |\n\nтекст';
    expect(ensureBlockMarker(table, 2, 't1')?.change).toEqual({
      from: 17,
      to: 17,
      insert: '\n^t1',
    });
  });

  it('существующая метка переиспользуется', () => {
    expect(ensureBlockMarker(TEXT, TEXT.indexOf('Абзац'), 'new')).toEqual({
      blockId: 'para',
      change: null,
    });
    expect(ensureBlockMarker(TEXT, TEXT.indexOf('| 1 |'), 'new')).toEqual({
      blockId: 'table1',
      change: null,
    });
  });

  it('id метки — только латиница, цифры и дефис', () => {
    expect(blockIdFrom('aB_3-xyz_long')).toBe('aBx3-xyz');
  });
});
