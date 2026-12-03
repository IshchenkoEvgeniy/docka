import { bodyStart } from './frontmatter';

/**
 * Начало документа простым текстом — для карточки на доске (ADR 0014): без свойств и без
 * разметки, ссылки — их подписи или названия, картинки опускаются.
 */
export function documentExcerpt(text: string, limit = 280): string {
  const plain = text
    .slice(bodyStart(text))
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(
      /!?\[\[([^\]|]*?)(?:\|([^\]]*))?\]\]/g,
      (_, target: string, label?: string) => label ?? target.replace(/#\^?/, ' › '),
    )
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+(\[[ xX]\]\s+)?|\d+[.)]\s+)/gm, '')
    .replace(/(\*\*|__|~~|`|\*|_)/g, '')
    .replace(/\s*\^[A-Za-z0-9-]+\s*$/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= limit) return plain;
  // Обрезка по границе слова, если она не слишком далеко от предела.
  const cut = plain.slice(0, limit);
  const space = cut.lastIndexOf(' ');
  const head = space > limit / 2 ? cut.slice(0, space) : cut;
  return `${head.trimEnd()}…`;
}
