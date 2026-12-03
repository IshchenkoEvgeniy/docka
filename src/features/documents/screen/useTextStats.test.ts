import { describe, expect, it } from 'vitest';
import { textStats } from './useTextStats';

describe('счётчики текста документа', () => {
  it('блок свойств не считается, пробелы — не символы', () => {
    expect(textStats('---\nстатус: черновик\n---\n# Акт 1\nГерой встречает Гаррета.')).toEqual({
      words: 5,
      characters: 27,
    });
  });

  it('пустой документ — ноль', () => {
    expect(textStats('')).toEqual({ words: 0, characters: 0 });
  });
});
