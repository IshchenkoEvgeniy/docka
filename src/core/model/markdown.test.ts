import { describe, expect, it } from 'vitest';
import { escapeMarkdown, markdownPath, markdownTable, richTextToMarkdown } from './markdown';
import type { RichNode } from './richText';

const text = (value: string, marks?: Record<string, unknown>): RichNode =>
  marks === undefined ? { type: 'text', text: value } : { type: 'text', text: value, marks };
const el = (name: string, children: RichNode[], attrs?: Record<string, unknown>): RichNode =>
  attrs === undefined
    ? { type: 'element', name, children }
    : { type: 'element', name, children, attrs };
const p = (...children: RichNode[]) => el('paragraph', children);

describe('Markdown из форматированного текста', () => {
  it('заголовки, абзацы, пометки и ссылки', () => {
    const markdown = richTextToMarkdown([
      el('heading', [text('Таверна')], { level: 2 }),
      p(text('Хозяин '), text('Борис', { bold: {} }), text(' и '), text('кот', { italic: {} })),
      p(
        text('карта', { link: { href: 'https://example.com/a b' } }),
        text(' и '),
        text('x*y', { code: {} }),
      ),
      p(),
    ]);
    expect(markdown).toBe(
      '## Таверна\n\nХозяин **Борис** и *кот*\n\n[карта](https://example.com/a%20b) и `x*y`',
    );
  });

  it('вложенные списки, задачи, цитата, код, упоминания и перенос строки', () => {
    const item = (...children: RichNode[]) => el('listItem', children);
    const markdown = richTextToMarkdown([
      el('bulletList', [
        item(p(text('Лес')), el('orderedList', [item(p(text('Волк')))])),
        item(p(text('Река'))),
      ]),
      el('taskList', [
        el('taskItem', [p(text('Сундук'))], { checked: true }),
        el('taskItem', [p(text('Ключ'))]),
      ]),
      el('blockquote', [p(text('Слово')), p(text('Дело'))]),
      el('codeBlock', [text('if (a) {\n  b();\n}')]),
      p(
        text('Видел '),
        el('mention', [], { id: 'entity-1', label: 'Бориса' }),
        el('hardBreak', []),
        el('mention', [], { id: 'tag-1', label: 'квест', mentionSuggestionChar: '#' }),
      ),
    ]);
    expect(markdown).toBe(
      [
        '- Лес\n  1. Волк\n- Река',
        '- [x] Сундук\n- [ ] Ключ',
        '> Слово\n>\n> Дело',
        '```\nif (a) {\n  b();\n}\n```',
        'Видел @Бориса  \n#квест',
      ].join('\n\n'),
    );
  });

  it('разметка в обычном тексте экранируется', () => {
    expect(escapeMarkdown('# не заголовок *и* [не] ссылка')).toBe(
      '\\# не заголовок \\*и\\* \\[не\\] ссылка',
    );
    expect(escapeMarkdown('1. не список\n- и это')).toBe('1\\. не список\n\\- и это');
    expect(markdownPath('assets/Мой файл (1).png')).toBe('assets/Мой%20файл%20%281%29.png');
  });

  it('таблица: экранирование «|», переносы и пустые ячейки', () => {
    expect(markdownTable(['Имя', 'Роль'], [['Борис', 'хозяин | повар'], ['Кот\nРыжий']])).toBe(
      '| Имя | Роль |\n| --- | --- |\n| Борис | хозяин \\| повар |\n| Кот Рыжий |   |',
    );
    expect(markdownTable([], [])).toBe('');
    expect(markdownTable(['', ' '], [['', '']])).toBe('');
  });
});
