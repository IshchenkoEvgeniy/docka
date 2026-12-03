import type { InlineContext, MarkdownConfig } from '@lezer/markdown';

/**
 * Ссылки Obsidian `[[Название#Раздел|подпись]]` и вставки `![[…]]` как узел разбора WikiLink
 * (ADR 0014). Без него `[[Гаррет]]` разбирался бы как обычная ссылка `[Гаррет]`. Один и тот же
 * узел видят редактор (живой просмотр) и данные (обратные ссылки).
 */

const OPEN = 91; // [
const CLOSE = 93; // ]
const BANG = 33; // !
const NEWLINE = 10;

function parseWikiLink(cx: InlineContext, next: number, pos: number): number {
  const embed = next === BANG;
  const open = embed ? pos + 1 : pos;
  if (cx.char(open) !== OPEN || cx.char(open + 1) !== OPEN) return -1;
  const bodyStart = open + 2;
  for (let index = bodyStart; index < cx.end; index += 1) {
    const char = cx.char(index);
    if (char === NEWLINE || char === OPEN) return -1;
    if (char !== CLOSE) continue;
    if (cx.char(index + 1) !== CLOSE || index === bodyStart) return -1;
    return cx.addElement(
      cx.elt('WikiLink', pos, index + 2, [
        cx.elt('WikiLinkMark', pos, bodyStart),
        cx.elt('WikiLinkMark', index, index + 2),
      ]),
    );
  }
  return -1;
}

export const WikiLink: MarkdownConfig = {
  defineNodes: ['WikiLink', 'WikiLinkMark'],
  parseInline: [{ name: 'WikiLink', before: 'Link', parse: parseWikiLink }],
};
