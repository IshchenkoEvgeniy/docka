import { GFM, parser } from '@lezer/markdown';
import type { Tree } from '@lezer/common';
import { maskFrontmatter } from './frontmatter';
import { Hashtag } from './hashtag';
import { WikiLink } from './wikiLink';

/**
 * Разбор текста документа Markdown (ADR 0014): тот же разборщик Lezer, что у редактора,
 * с таблицами, задачами и зачёркиванием GitHub, ссылками и тегами Obsidian. Чистые функции, без DOM.
 */
const markdownParser = parser.configure([GFM, WikiLink, Hashtag]);

/** Блок свойств в начале заменяется пробелами: позиции те же, ложных заголовков нет. */
export function parseMarkdown(text: string): Tree {
  return markdownParser.parse(maskFrontmatter(text));
}
