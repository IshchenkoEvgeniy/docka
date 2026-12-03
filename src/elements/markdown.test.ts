import { describe, expect, it } from 'vitest';
import { ElementSchema, plainToRichText, type BoardElement } from '../core';
import { definitionFor, elementTypes } from './registry';
import type { MarkdownContext } from './types';

function element(type: string, data: Record<string, unknown> = {}): BoardElement {
  return ElementSchema.parse({
    id: 'element-01',
    boardId: 'board-0001',
    type,
    x: 0,
    y: 0,
    width: 200,
    height: 100,
    z: 0,
    parentId: null,
    color: 'default',
    locked: false,
    tags: {},
    data,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  });
}

const context: MarkdownContext = {
  asset: (asset, name) => `assets/${name === '' ? asset : name}`,
  entity: (entityId) => `### ${entityId}`,
  board: (boardId) => `[${boardId}](${boardId}.md)`,
  document: () => '',
  children: () => 'Дочерняя заметка',
};

const markdown = (type: string, data: Record<string, unknown>, text: string | null = null) =>
  definitionFor(type).toMarkdown(
    element(type, data),
    text === null ? null : plainToRichText(text),
    context,
  );

describe('toMarkdown типов элементов', () => {
  it('тексты: заметка, текст, фигура, рамка, заголовок, колонка', () => {
    expect(markdown('note', {}, 'Строка 1\nСтрока *2*')).toBe('Строка 1\n\nСтрока \\*2\\*');
    expect(markdown('note', { text: 'Старая # заметка' })).toBe('Старая # заметка');
    expect(markdown('note', {}, '# не заголовок')).toBe('\\# не заголовок');
    expect(markdown('shape', { shape: 'ellipse' }, 'Вход')).toBe('Вход');
    expect(markdown('frame', {}, 'Подвал')).toBe('## Подвал');
    expect(markdown('title', {}, 'Глава\n1')).toBe('## Глава 1');
    expect(markdown('column', {}, 'НПС')).toBe('## НПС\n\nДочерняя заметка');
    expect(markdown('column', {}, '')).toBe('Дочерняя заметка');
  });

  it('файлы, ссылки, доска, сущность, образец цвета', () => {
    const asset = `${'a'.repeat(64)}.mp4`;
    expect(markdown('image', { asset, naturalWidth: 1, naturalHeight: 1, name: 'Мой план' })).toBe(
      '![Мой план](assets/Мой%20план)',
    );
    expect(markdown('video', { asset, name: 'Ролик.mp4', mime: 'video/mp4' })).toBe(
      '[Ролик.mp4](assets/Ролик.mp4)',
    );
    expect(markdown('audio', { asset, name: 'Тема', mime: 'audio/mpeg' })).toBe(
      '[Тема](assets/Тема)',
    );
    expect(markdown('file', { asset, name: 'ГДД', mime: 'application/pdf', size: 1 })).toBe(
      '[ГДД](assets/ГДД)',
    );
    expect(
      markdown('link', { url: 'https://example.com/a b', title: 'Пример', description: 'О сайте' }),
    ).toBe('[Пример](https://example.com/a%20b)  \nО сайте');
    expect(markdown('link', { url: 'https://example.com' })).toBe(
      '[https://example.com](https://example.com)',
    );
    expect(markdown('board', { boardId: 'board-cellar' })).toBe('[board-cellar](board-cellar.md)');
    expect(markdown('entity', { entityId: 'entity-boris', view: 'card' })).toBe('### entity-boris');
  });

  it('у каждого типа битые данные дают пустой Markdown, а не ошибку', () => {
    for (const type of elementTypes) {
      const broken = definitionFor(type).toMarkdown(
        element(type, { asset: 42, items: 'x', boardId: 1, url: 7, entityId: 3, rows: 1 }),
        null,
        context,
      );
      expect(typeof broken).toBe('string');
    }
    expect(markdown('image', { asset: 42 })).toBe('');
  });

  it('карточка без файла — только имя; пустые пункты чек-листа пропускаются', () => {
    const empty: MarkdownContext = { ...context, asset: () => '' };
    const file = element('file', { asset: '', name: 'Черновик', mime: 'text/plain', size: 0 });
    expect(definitionFor('file').toMarkdown(file, null, empty)).toBe('Черновик');
    expect(
      markdown('checklist', {
        items: {
          a: { text: '', done: false, order: 1 },
          b: { text: 'Ключ', done: false, order: 2 },
        },
      }),
    ).toBe('- [ ] Ключ');
  });
});
