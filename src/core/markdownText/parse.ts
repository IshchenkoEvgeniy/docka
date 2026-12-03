import { GFM, parser } from '@lezer/markdown';
import type { Tree } from '@lezer/common';

/**
 * Разбор текста документа Markdown (ADR 0014): тот же разборщик Lezer, что у редактора,
 * с таблицами, задачами и зачёркиванием GitHub. Чистые функции, без DOM.
 */
const markdownParser = parser.configure(GFM);

export function parseMarkdown(text: string): Tree {
  return markdownParser.parse(text);
}
