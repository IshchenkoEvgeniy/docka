import { describe, expect, it } from 'vitest';
import { ElementSchema, type BoardElement } from '../../core';
import { definitionFor } from '../registry';
import type { MarkdownContext } from '../types';
import { IMAGE_COMMENT_LIMIT } from './image';

const ASSET = `${'b'.repeat(64)}.png`;

function picture(data: Record<string, unknown>): BoardElement {
  return ElementSchema.parse({
    id: 'image-001',
    boardId: 'board-0001',
    type: 'image',
    x: 0,
    y: 0,
    width: 320,
    height: 240,
    z: 0,
    parentId: null,
    color: 'default',
    locked: false,
    tags: {},
    data: { asset: ASSET, naturalWidth: 640, naturalHeight: 480, ...data },
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  });
}

const context: MarkdownContext = {
  asset: (_asset, name) => `assets/${name}`,
  entity: () => '',
  board: () => '',
  document: () => '',
  children: () => '',
};

describe('комментарий к картинке', () => {
  const image = definitionFor('image');

  it('у картинки есть комментарий, у заметки — нет', () => {
    expect(image.comment).not.toBeNull();
    expect(definitionFor('note').comment).toBeNull();
  });

  it('читается из data; старая картинка без поля — пустой комментарий', () => {
    expect(image.comment?.read(picture({ comment: '  Вход в подземелье ' }))).toBe(
      'Вход в подземелье',
    );
    expect(image.comment?.read(picture({}))).toBe('');
  });

  it('правка data обрезает пробелы и длину', () => {
    expect(image.comment?.changes('  Карта  ')).toEqual({ comment: 'Карта' });
    const long = image.comment?.changes('я'.repeat(IMAGE_COMMENT_LIMIT + 10));
    expect(String(long?.comment)).toHaveLength(IMAGE_COMMENT_LIMIT);
  });

  it('слишком длинный комментарий из файла — битые данные, а не падение', () => {
    const broken = picture({ comment: 'я'.repeat(IMAGE_COMMENT_LIMIT + 1) });
    expect(image.comment?.read(broken)).toBe('');
    expect(image.toPlainText(broken, null)).toBe('');
  });

  it('попадает в поиск и в Markdown под картинкой', () => {
    const element = picture({ name: 'План', comment: 'Этаж *1*' });
    expect(image.toPlainText(element, null)).toBe('План\nЭтаж *1*');
    expect(image.toMarkdown(element, null, context)).toBe('![План](assets/План)\n\nЭтаж \\*1\\*');
    expect(image.toMarkdown(picture({ name: 'План' }), null, context)).toBe('![План](assets/План)');
  });
});
