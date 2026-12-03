import {
  hasTag,
  normalizeName,
  tagIdsOf,
  type DocumentFacts,
  type MarkdownDocument,
  type Tag,
} from '../../../core';

/**
 * Есть ли у документа тег (с вложенными: «мир» находит и «мир/город»): отмеченный у записи
 * или `#тег` в тексте, совпадающий по имени (ТЗ, раздел 7; ADR 0014).
 */
export function documentHasTag(
  document: MarkdownDocument,
  facts: DocumentFacts | undefined,
  tagName: string,
  tags: ReadonlyMap<string, Tag>,
): boolean {
  if (hasTag(tagIdsOf(document.tags), tagName, tags)) return true;
  const wanted = normalizeName(tagName);
  return (facts?.tags ?? []).some((name) => {
    const normalized = normalizeName(name);
    return normalized === wanted || normalized.startsWith(`${wanted}/`);
  });
}
