import { describe, expect, it } from 'vitest';
import { analyzeDocument } from './analyze';
import { documentSections } from './sections';

describe('разбор документа для индекса', () => {
  it('теги: после пробела или в начале строки, с буквой; без повторов', () => {
    const text =
      '#сюжет Идём в таверну #мир/город и #Сюжет.\nНе теги: #1, адрес https://site.ru/#часть, слово#тег\n# Заголовок';
    expect(analyzeDocument(text).tags).toEqual(['сюжет', 'мир/город']);
  });

  it('ссылки со строкой контекста и число открытых задач', () => {
    const text = 'Вступление\n- [ ] Найти [[Гаррет]]\n- [x] Пролог\n- [ ] Финал';
    const facts = analyzeDocument(text);
    expect(facts.links.map((link) => [link.target, link.line])).toEqual([
      ['Гаррет', '- [ ] Найти [[Гаррет]]'],
    ]);
    expect(facts.openTasks).toBe(2);
  });

  it('разделы: текст до первого заголовка и каждый раздел отдельно', () => {
    expect(documentSections('Вступление\n# Акт 1\nтекст\n## Таверна\nшум')).toEqual([
      { heading: null, text: 'Вступление' },
      { heading: 'Акт 1', text: '# Акт 1\nтекст' },
      { heading: 'Таверна', text: '## Таверна\nшум' },
    ]);
  });
});

describe('разбор документа: свойства', () => {
  it('теги из «теги:» и ссылки из свойств попадают в индекс', () => {
    const text =
      '---\nтеги: [сюжет, "#мир"]\nгерой: "[[Гаррет]]"\nместа:\n  - "[[Таверна]]"\n---\n# Акт\n#сюжет';
    const facts = analyzeDocument(text);
    expect(facts.tags).toEqual(['сюжет', 'мир']);
    expect(facts.links.map((link) => [link.target, link.line])).toEqual([
      ['Гаррет', 'герой: "[[Гаррет]]"'],
      ['Таверна', 'места: - "[[Таверна]]"'],
    ]);
  });
});
