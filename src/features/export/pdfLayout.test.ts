import { describe, expect, it } from 'vitest';
import { MAX_PAGE_POINTS, POINTS_PER_UNIT, SHEET_MARGIN, layoutPdfPages } from './pdfLayout';
import { MAX_EXPORT_PIXELS, MAX_EXPORT_SIDE } from './plan';

const A4_TILE = {
  width: (595.28 - SHEET_MARGIN * 2) / POINTS_PER_UNIT,
  height: (841.89 - SHEET_MARGIN * 2) / POINTS_PER_UNIT,
};

describe('раскладка страниц PDF', () => {
  it('одна страница — размер доски в 100 % и снимок в два раза плотнее', () => {
    const [sheet, ...rest] = layoutPdfPages({ x: -50, y: 10, width: 800, height: 600 }, 'fit');
    expect(rest).toEqual([]);
    expect(sheet).toEqual({
      pageWidth: 600,
      pageHeight: 450,
      region: { x: -50, y: 10, width: 800, height: 600 },
      placement: { x: 0, y: 0, width: 600, height: 450 },
      pixelRatio: 2,
    });
  });

  it('огромная доска на одной странице укладывается в пределы PDF и холста', () => {
    const bounds = { x: 0, y: 0, width: 40_000, height: 10_000 };
    const [sheet] = layoutPdfPages(bounds, 'fit');
    expect(sheet?.pageWidth).toBeCloseTo(MAX_PAGE_POINTS);
    expect(sheet?.pageHeight).toBeCloseTo(MAX_PAGE_POINTS / 4);
    const ratio = sheet?.pixelRatio ?? 0;
    expect(bounds.width * ratio).toBeLessThanOrEqual(MAX_EXPORT_SIDE);
    expect(bounds.width * bounds.height * ratio * ratio).toBeLessThanOrEqual(MAX_EXPORT_PIXELS);
  });

  it('маленькая доска — один лист A4 с полями, книжная ориентация', () => {
    const sheets = layoutPdfPages({ x: 0, y: 0, width: 300, height: 400 }, 'a4');
    expect(sheets).toHaveLength(1);
    expect(sheets[0]?.pageWidth).toBe(595.28);
    expect(sheets[0]?.placement).toEqual({
      x: SHEET_MARGIN,
      y: SHEET_MARGIN,
      width: 225,
      height: 300,
    });
  });

  it('широкая доска режется на листы: строки сверху вниз, без лишних полосок', () => {
    const bounds = { x: 100, y: 0, width: A4_TILE.height * 3, height: A4_TILE.width };
    const sheets = layoutPdfPages(bounds, 'a4');
    expect(sheets).toHaveLength(3);
    expect(sheets.every((sheet) => sheet.pageWidth === 841.89)).toBe(true);
    expect(sheets.map((sheet) => Math.round(sheet.region.x))).toEqual([
      100,
      Math.round(100 + A4_TILE.height),
      Math.round(100 + A4_TILE.height * 2),
    ]);
  });

  it('ориентация с меньшим числом листов; последний лист частичный', () => {
    const bounds = { x: 0, y: 0, width: A4_TILE.width * 1.5, height: A4_TILE.height * 2 };
    const sheets = layoutPdfPages(bounds, 'a4');
    expect(sheets).toHaveLength(4);
    expect(sheets[1]?.region.width).toBeCloseTo(A4_TILE.width / 2);
    expect(sheets[1]?.placement.width).toBeCloseTo((A4_TILE.width / 2) * POINTS_PER_UNIT);
    expect(sheets[2]?.region.y).toBeCloseTo(A4_TILE.height);
  });

  it('A3 вмещает больше, чем A4; пустая область — без страниц', () => {
    const bounds = { x: 0, y: 0, width: 3000, height: 2000 };
    expect(layoutPdfPages(bounds, 'a3').length).toBeLessThan(layoutPdfPages(bounds, 'a4').length);
    expect(layoutPdfPages({ x: 0, y: 0, width: 0, height: 10 }, 'a4')).toEqual([]);
  });
});
