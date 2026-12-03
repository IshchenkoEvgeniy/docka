import type { InlineContext, MarkdownConfig } from '@lezer/markdown';

/**
 * Теги в тексте документа `#тег` и `#мир/города` (ТЗ, раздел 7; ADR 0014): `#` после пробела
 * или в начале строки, в теге хотя бы одна буква — `#1` и якорь адреса `…/#часть` не теги.
 */

const HASH = 35;
const TAG_CHAR = /[\p{L}\p{N}_\-/]/u;
const LETTER = /\p{L}/u;
const SPACE = /\s/u;

function parseHashtag(cx: InlineContext, next: number, pos: number): number {
  if (next !== HASH) return -1;
  if (pos > cx.offset && !SPACE.test(String.fromCharCode(cx.char(pos - 1)))) return -1;
  let end = pos + 1;
  let letter = false;
  while (end < cx.end) {
    const char = String.fromCharCode(cx.char(end));
    if (!TAG_CHAR.test(char)) break;
    if (LETTER.test(char)) letter = true;
    end += 1;
  }
  if (!letter) return -1;
  return cx.addElement(cx.elt('Hashtag', pos, end, [cx.elt('HashtagMark', pos, pos + 1)]));
}

export const Hashtag: MarkdownConfig = {
  defineNodes: ['Hashtag', 'HashtagMark'],
  parseInline: [{ name: 'Hashtag', before: 'Emphasis', parse: parseHashtag }],
};
