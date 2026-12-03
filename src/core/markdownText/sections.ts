import { bodyStart } from './frontmatter';
import { documentOutline } from './outline';
import { normalizeName } from './resolve';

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

/**
 * Текст раздела для вставки `![[Документ#Раздел]]`: от строки заголовка до следующего заголовка
 * того же или более высокого уровня. Без раздела — весь текст после блока свойств.
 * null — раздела с таким названием нет.
 */
export function sectionText(text: string, heading: string | null): string | null {
  const body = text.slice(bodyStart(text));
  if (heading === null) return body.trim();
  const wanted = normalizeName(heading);
  const outline = documentOutline(text);
  const index = outline.findIndex((item) => normalizeName(item.title) === wanted);
  const start = outline[index];
  if (start === undefined) return null;
  const next = outline.slice(index + 1).find((item) => item.level <= start.level);
  return text.slice(start.from, next?.from ?? text.length).trim();
}
