import { GFM, parser } from '@lezer/markdown';
import type { Tree } from '@lezer/common';
import { WikiLink } from './wikiLink';

/**
 * Разбор текста документа Markdown (ADR 0014): тот же разборщик Lezer, что у редактора,
 * с таблицами, задачами и зачёркиванием GitHub и ссылками Obsidian. Чистые функции, без DOM.
 */
const markdownParser = parser.configure([GFM, WikiLink]);

export function parseMarkdown(text: string): Tree {
  return markdownParser.parse(text);
}
