import { documentOutline } from './outline';

/** Раздел документа для поиска: заголовок (null — текст до первого заголовка) и текст. */
export interface DocumentSection {
  readonly heading: string | null;
  readonly text: string;
}

/** Документ по разделам: каждый заголовок начинает новый раздел; пустые разделы опускаются. */
export function documentSections(text: string): DocumentSection[] {
  const headings = documentOutline(text);
  const starts: { readonly heading: string | null; readonly from: number }[] = [
    { heading: null, from: 0 },
    ...headings.map((h) => ({ heading: h.title, from: h.from })),
  ];
  return starts
    .map((start, index) => ({
      heading: start.heading,
      text: text.slice(start.from, starts[index + 1]?.from ?? text.length).trim(),
    }))
    .filter((section) => section.text !== '');
}
