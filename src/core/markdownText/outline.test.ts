import { describe, expect, it } from 'vitest';
import { documentOutline } from './outline';

describe('оглавление документа', () => {
  it('заголовки по порядку с уровнем и началом строки', () => {
    const text = '# Акт 1\nтекст\n## Таверна ##\n\nВступление\n---\n\n### Подвал';
    expect(documentOutline(text)).toEqual([
      { level: 1, title: 'Акт 1', from: 0 },
      { level: 2, title: 'Таверна', from: text.indexOf('## Таверна') },
      { level: 2, title: 'Вступление', from: text.indexOf('Вступление') },
      { level: 3, title: 'Подвал', from: text.indexOf('### Подвал') },
    ]);
  });

  it('«#» в блоке кода и без пробела — не заголовок', () => {
    expect(documentOutline('```\n# не заголовок\n```\n#тег\n#')).toEqual([
      { level: 1, title: '', from: '```\n# не заголовок\n```\n#тег\n'.length },
    ]);
  });

  it('пустой документ — пустое оглавление', () => {
    expect(documentOutline('')).toEqual([]);
  });
});

describe('оглавление: метки блоков', () => {
  it('метка ^id не входит в название раздела', () => {
    expect(documentOutline('## Задачи ^tasks')[0]?.title).toBe('Задачи');
  });
});
