import type { Rect } from '../../canvas';
import { MAX_EXPORT_PIXELS, MAX_EXPORT_SIDE } from './plan';

/** 'fit' — вся доска на одной странице своего размера; иначе — листы бумаги. */
export type PdfPaper = 'fit' | 'a4' | 'a3';

/** Одна страница PDF: какая часть доски (мировые единицы) и куда на листе (пункты). */
export interface PdfSheet {
  readonly pageWidth: number;
  readonly pageHeight: number;
  readonly region: Rect;
  readonly placement: Rect;
  /** Плотность снимка: пикселей на мировую единицу. */
  readonly pixelRatio: number;
}

/** 1 мировая единица = 1 CSS-пиксель = 0,75 пункта: на листе доска печатается в 100 %. */
export const POINTS_PER_UNIT = 0.75;
/** Предел размера страницы в Acrobat — 200 дюймов. */
export const MAX_PAGE_POINTS = 14_400;
export const SHEET_MARGIN = 28;
export const MAX_PDF_PAGES = 300;
/** Для печати снимок вдвое плотнее экрана. */
const PRINT_PIXEL_RATIO = 2;
/** Погрешность деления не должна давать лишнюю страницу-полоску. */
const EPSILON = 1e-6;

const PAPER: Record<Exclude<PdfPaper, 'fit'>, { width: number; height: number }> = {
  a4: { width: 595.28, height: 841.89 },
  a3: { width: 841.89, height: 1190.55 },
};

function fitPixelRatio(bounds: Rect): number {
  return Math.min(
    PRINT_PIXEL_RATIO,
    MAX_EXPORT_SIDE / Math.max(bounds.width, bounds.height),
    Math.sqrt(MAX_EXPORT_PIXELS / (bounds.width * bounds.height)),
  );
}

function singlePage(bounds: Rect): PdfSheet[] {
  const scale = Math.min(POINTS_PER_UNIT, MAX_PAGE_POINTS / Math.max(bounds.width, bounds.height));
  const width = bounds.width * scale;
  const height = bounds.height * scale;
  return [
    {
      pageWidth: width,
      pageHeight: height,
      region: bounds,
      placement: { x: 0, y: 0, width, height },
      pixelRatio: fitPixelRatio(bounds),
    },
  ];
}

function tile(bounds: Rect, pageWidth: number, pageHeight: number): PdfSheet[] {
  const tileWidth = (pageWidth - SHEET_MARGIN * 2) / POINTS_PER_UNIT;
  const tileHeight = (pageHeight - SHEET_MARGIN * 2) / POINTS_PER_UNIT;
  const columns = Math.ceil(bounds.width / tileWidth - EPSILON);
  const rows = Math.ceil(bounds.height / tileHeight - EPSILON);
  const sheets: PdfSheet[] = [];
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const x = bounds.x + column * tileWidth;
      const y = bounds.y + row * tileHeight;
      const width = Math.min(tileWidth, bounds.x + bounds.width - x);
      const height = Math.min(tileHeight, bounds.y + bounds.height - y);
      sheets.push({
        pageWidth,
        pageHeight,
        region: { x, y, width, height },
        placement: {
          x: SHEET_MARGIN,
          y: SHEET_MARGIN,
          width: width * POINTS_PER_UNIT,
          height: height * POINTS_PER_UNIT,
        },
        pixelRatio: PRINT_PIXEL_RATIO,
      });
    }
  return sheets;
}

/** Ориентация листа — та, при которой страниц меньше; при равенстве — по форме доски. */
export function layoutPdfPages(bounds: Rect, paper: PdfPaper): PdfSheet[] {
  if (bounds.width <= 0 || bounds.height <= 0) return [];
  if (paper === 'fit') return singlePage(bounds);
  const { width, height } = PAPER[paper];
  const portrait = tile(bounds, width, height);
  const landscape = tile(bounds, height, width);
  if (portrait.length !== landscape.length)
    return portrait.length < landscape.length ? portrait : landscape;
  return bounds.width > bounds.height ? landscape : portrait;
}
