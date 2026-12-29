import { describe, expect, it } from 'vitest';
import { importFileLinks, referencedFiles, resolveImportPath } from './importLinks';

describe('импорт Markdown: ссылки на файлы', () => {
  it('путь файла относительно документа', () => {
    expect(resolveImportPath('Мир/Города/Порт.md', '../карта%20порта.png')).toBe(
      'Мир/карта порта.png',
    );
    expect(resolveImportPath('Сюжет.md', './img/a.png')).toBe('img/a.png');
    expect(resolveImportPath('a/b.md', '/вложения/x.pdf')).toBe('вложения/x.pdf');
  });

  it('вставки Obsidian и ссылки Markdown — на файлы проекта; внешнее и документы не трогаются', () => {
    const text =
      'Карта: ![[порт.png|300]]\n![схема](../схема.png) и [план](план.pdf)\n[[Гаррет]], [сайт](https://example.com), [док](Другой.md), ![[нет.png]]';
    const assets = new Map([
      ['порт.png', 'a1.png'],
      ['схема.png', 'b2.png'],
      ['Мир/план.pdf', 'c3.pdf'],
    ]);
    const result = importFileLinks(text, 'Мир/Сюжет.md', (path) => assets.get(path) ?? null);
    expect(result).toBe(
      'Карта: ![порт.png](assets/a1.png)\n![схема](assets/b2.png) и [план](assets/c3.pdf)\n[[Гаррет]], [сайт](https://example.com), [док](Другой.md), ![[нет.png]]',
    );
  });

  it('нужные файлы: пути и имена вставок', () => {
    expect(referencedFiles('![[a.png]] ![x](img/b.png) [y](c.pdf)', 'Д/доc.md')).toEqual({
      paths: ['Д/img/b.png', 'Д/c.pdf'],
      names: ['a.png'],
    });
  });

  it('адрес со скобками, пробелами в <…> и подписью; чужая папка assets — не файлы проекта', () => {
    const seen: string[] = [];
    const text =
      '![а](карта(1).png) ![б](<мой план.png>) ![в](вид.png "Подпись") ![г](assets/фото.png)';
    const result = importFileLinks(text, 'Сюжет.md', (path) => {
      seen.push(path);
      return 'f.png';
    });
    expect(seen).toEqual(['карта(1).png', 'мой план.png', 'вид.png', 'assets/фото.png']);
    expect(result).toBe(
      '![а](assets/f.png) ![б](assets/f.png) ![в](assets/f.png) ![г](assets/f.png)',
    );
  });

  it('файл проекта повторно не переводится', () => {
    const text = `![а](assets/${'a'.repeat(64)}.png)`;
    expect(importFileLinks(text, 'Сюжет.md', () => 'другой.png')).toBe(text);
  });
});
