import { describe, expect, it } from 'vitest';
import { documentBlockEdit } from './blockEdits';
import { findBlock } from './blocks';

const table = '| Name |\n| --- |\n| Mira |\n^table01';
const document = `Соседний текст\n\n${table}\n\nЗавершение`;

describe('порядок и копирование блоков документа', () => {
  it('переносит ссылку вместе с таблицей одной правкой', () => {
    const change = documentBlockEdit(document, document.indexOf('Mira'), 'up');
    if (change === null) throw new Error('нет операции перемещения');
    const moved = document.slice(0, change.from) + change.insert + document.slice(change.to);
    expect(moved).toBe(`${table}\n\nСоседний текст\n\nЗавершение`);
    expect(findBlock(moved, 'table01')?.from).toBe(0);
  });

  it('копирует блок без копирования идентификатора', () => {
    const change = documentBlockEdit(document, document.indexOf('Mira'), 'duplicate');
    expect(change?.insert).toBe('\n\n| Name |\n| --- |\n| Mira |');
  });

  it('не удаляет похожую на метку строку внутри кода', () => {
    const code = '```\n^constant\n```\n^code01';
    expect(documentBlockEdit(code, 0, 'duplicate')?.insert).toBe('\n\n```\n^constant\n```');
  });
});
