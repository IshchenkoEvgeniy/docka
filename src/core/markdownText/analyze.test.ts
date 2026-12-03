import { describe, expect, it } from 'vitest';
import { analyzeDocument } from './analyze';
import { documentSections, sectionText } from './sections';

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

describe('текст раздела для вставки', () => {
  const text =
    '---\nстатус: да\n---\nВступление\n# Акт 1\nначало\n## Таверна\nшум\n### Подвал\nбочки\n## Порт\nкорабли\n# Акт 2';
  it('до следующего заголовка того же или более высокого уровня', () => {
    expect(sectionText(text, 'таверна')).toBe('## Таверна\nшум\n### Подвал\nбочки');
    expect(sectionText(text, 'Акт 1')).toBe(
      '# Акт 1\nначало\n## Таверна\nшум\n### Подвал\nбочки\n## Порт\nкорабли',
    );
  });

  it('без раздела — текст без свойств; неизвестный раздел — null', () => {
    expect(sectionText(text, null)?.startsWith('Вступление')).toBe(true);
    expect(sectionText(text, 'Нет такого')).toBeNull();
  });
});
