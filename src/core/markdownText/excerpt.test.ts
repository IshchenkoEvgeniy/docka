import { describe, expect, it } from 'vitest';
import { documentExcerpt } from './excerpt';

describe('начало документа для карточки', () => {
  it('без свойств, разметки, картинок; ссылки — подписью или названием', () => {
    const text =
      '---\nстатус: да\n---\n# Акт 1\nГерой встречает **[[Гаррет]]** и [[Таверна#Подвал|подвал]].\n![карта](assets/x.png)\n- [ ] Найти [ключ](https://example.com)';
    expect(documentExcerpt(text)).toBe('Акт 1 Герой встречает Гаррет и подвал. Найти ключ');
  });

  it('длинный текст обрезается многоточием', () => {
    expect(documentExcerpt('слово '.repeat(100), 20)).toBe('слово слово слово…');
  });
});
