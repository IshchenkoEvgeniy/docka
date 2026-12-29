import { describe, expect, it } from 'vitest';
import {
  bodyStart,
  frontmatterRange,
  maskFrontmatter,
  parseProperties,
  propertyChange,
  type TextChange,
} from './frontmatter';
import { documentOutline } from './outline';

const DOC = [
  '---',
  'статус: черновик',
  'теги: [сюжет, "акт 1"]',
  'готово: false',
  'глава: 3',
  'срок: 2026-12-31',
  'герой: "[[Гаррет]]"',
  'места:',
  '  - Таверна',
  '  - Порт',
  '# комментарий',
  '---',
  '# Акт 1',
  'текст',
].join('\n');

const apply = (text: string, change: TextChange | null) =>
  change === null ? text : text.slice(0, change.from) + change.insert + text.slice(change.to);

describe('блок свойств', () => {
  it('находится только в самом начале и только закрытым', () => {
    expect(frontmatterRange(DOC)).toEqual({
      to: DOC.indexOf('---\n# Акт') + 3,
      bodyFrom: DOC.indexOf('# Акт'),
    });
    expect(frontmatterRange('текст\n---\nа: б\n---')).toBeNull();
    expect(frontmatterRange('---\nа: б\nбез конца')).toBeNull();
    expect(bodyStart('без свойств')).toBe(0);
  });

  it('маска сохраняет позиции и убирает ложный заголовок из оглавления', () => {
    const masked = maskFrontmatter(DOC);
    expect(masked).toHaveLength(DOC.length);
    expect(documentOutline(masked)).toEqual([
      { level: 1, title: 'Акт 1', from: DOC.indexOf('# Акт') },
    ]);
  });

  it('значения: текст, список, да/нет, число, дата, ссылка, многострочный список', () => {
    expect(parseProperties(DOC).map((property) => [property.key, property.value])).toEqual([
      ['статус', { kind: 'text', value: 'черновик' }],
      ['теги', { kind: 'list', value: ['сюжет', 'акт 1'] }],
      ['готово', { kind: 'boolean', value: false }],
      ['глава', { kind: 'number', value: 3 }],
      ['срок', { kind: 'date', value: '2026-12-31' }],
      ['герой', { kind: 'link', value: 'Гаррет' }],
      ['места', { kind: 'list', value: ['Таверна', 'Порт'] }],
    ]);
  });

  it('правка меняет только строки свойства; комментарий и текст остаются', () => {
    const edited = apply(DOC, propertyChange(DOC, 'места', { kind: 'list', value: ['Шахта'] }));
    expect(edited).toContain('места:\n  - Шахта\n# комментарий');
    expect(edited.endsWith('# Акт 1\nтекст')).toBe(true);
    const removed = apply(edited, propertyChange(edited, 'готово', null));
    expect(removed).not.toContain('готово');
    expect(parseProperties(removed).map((property) => property.key)).toEqual([
      'статус',
      'теги',
      'глава',
      'срок',
      'герой',
      'места',
    ]);
  });

  it('новое свойство — перед закрывающей чертой, а без блока — новым блоком', () => {
    const added = apply(
      DOC,
      propertyChange(DOC, 'локация', { kind: 'text', value: 'Порт: север' }),
    );
    expect(added).toContain('локация: "Порт: север"\n---\n# Акт 1');
    expect(
      apply('Текст', propertyChange('Текст', 'статус', { kind: 'text', value: 'готово' })),
    ).toBe('---\nстатус: готово\n---\nТекст');
  });

  it('строки, похожие на числа и да/нет, сохраняются текстом в кавычках', () => {
    const text = apply('Т', propertyChange('Т', 'код', { kind: 'text', value: '42' }));
    expect(text).toContain('код: "42"');
    expect(parseProperties(text)[0]?.value).toEqual({ kind: 'text', value: '42' });
  });

  it('кавычки, запятая и обратная черта в значениях читаются как написаны', () => {
    const text = '---\nимя: "Он сказал \\"да\\""\nтеги: ["акт 1, сцена 2", финал]\n---\n';
    const values = parseProperties(text).map((item) => item.value);
    expect(JSON.stringify(values)).toContain('Он сказал \\"да\\"');
    expect(JSON.stringify(values)).toContain('"акт 1, сцена 2"');
  });

  it('апостроф внутри слова — не кавычка', () => {
    const text = "---\ntags: [don't, can't, 'a, b']\n---\n";
    expect(parseProperties(text)[0]?.value).toEqual({
      kind: 'list',
      value: ["don't", "can't", 'a, b'],
    });
  });
});
