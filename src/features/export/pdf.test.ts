import { describe, expect, it } from 'vitest';
import { createPdf, type PdfPage } from './pdf';

const decoder = new TextDecoder('latin1');

function page(width: number, height: number, jpeg: number[]): PdfPage {
  return {
    width,
    height,
    image: {
      jpeg: new Uint8Array(jpeg),
      pixelWidth: 4,
      pixelHeight: 2,
      x: 28,
      y: 28,
      width: 100,
      height: 50,
    },
  };
}

describe('генератор PDF', () => {
  it('таблица xref указывает на начало каждого объекта, trailer — на таблицу', () => {
    const bytes = createPdf([page(595.28, 841.89, [0xff, 0xd8, 0xff, 0xd9]), page(300, 200, [1])]);
    const text = decoder.decode(bytes);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.endsWith('%%EOF\n')).toBe(true);
    const startxref = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(startxref, startxref + 4)).toBe('xref');
    const entries = text
      .slice(startxref)
      .split('\n')
      .slice(3, 3 + 8);
    entries.forEach((entry, index) => {
      const offset = Number(entry.slice(0, 10));
      expect(text.slice(offset).startsWith(`${String(index + 1)} 0 obj`)).toBe(true);
    });
    expect(text).toContain('/Size 9 /Root 1 0 R');
  });

  it('страницы, размеры и JPEG без перекодирования', () => {
    const jpeg = [0xff, 0xd8, 0x10, 0x20, 0xff, 0xd9];
    const bytes = createPdf([page(595.28, 841.89, jpeg), page(300, 200, jpeg)]);
    const text = decoder.decode(bytes);
    expect(text).toContain('/Kids [3 0 R 6 0 R] /Count 2');
    expect(text).toContain('/MediaBox [0 0 595.28 841.89]');
    expect(text).toContain('/MediaBox [0 0 300 200]');
    expect(text).toContain('/Width 4 /Height 2');
    expect(text).toContain('/Filter /DCTDecode /Length 6');
    // Отступ сверху 28 пт: низ картинки на высоте страницы − 28 − 50.
    expect(text).toContain('q 100 0 0 50 28 763.89 cm /Im0 Do Q');
    expect(text).toContain(`stream\n${decoder.decode(new Uint8Array(jpeg))}\nendstream`);
  });

  it('без страниц PDF не создаётся', () => {
    expect(() => createPdf([])).toThrow();
  });
});
