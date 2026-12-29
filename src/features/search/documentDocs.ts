import type * as Y from 'yjs';
import {
  analyzeDocument,
  documentSections,
  folderLookup,
  isDocumentInTrash,
  normalizeName,
  tagIdsOf,
  type MarkdownDocument,
} from '../../core';
import { readDocumentFolders, readDocuments, readTags } from '../../data';
import { t } from '../../i18n';
import type { SearchDoc } from './searchDocs';

/** Живые документы проекта (не в корзине и не в удалённой папке). */
export function liveDocuments(projectDoc: Y.Doc): MarkdownDocument[] {
  const lookup = folderLookup(readDocumentFolders(projectDoc).items);
  return readDocuments(projectDoc).items.filter((document) => !isDocumentInTrash(document, lookup));
}

/** Теги документа: отмеченные у записи и `#теги` из текста, сопоставленные с тегами проекта по имени. */
function tagsOf(projectDoc: Y.Doc, document: MarkdownDocument, names: readonly string[]): string[] {
  const byName = new Map(
    readTags(projectDoc).items.map((tag) => [normalizeName(tag.name), tag.id as string]),
  );
  const fromText = names.flatMap((name) => {
    const id = byName.get(normalizeName(name));
    return id === undefined ? [] : [id];
  });
  return [...new Set([...tagIdsOf(document.tags), ...fromText])];
}

/**
 * Документ в поиске — по записи на раздел (ТЗ, раздел 6А): найденный раздел открывается
 * на своём заголовке. Название документа ищется вместе с первым разделом.
 */
export function documentDocs(
  projectDoc: Y.Doc,
  document: MarkdownDocument,
  text: string,
): SearchDoc[] {
  const title = document.title.trim() === '' ? t('documents.untitled') : document.title;
  const tags = tagsOf(projectDoc, document, analyzeDocument(text).tags);
  const sections = documentSections(text);
  const parts = sections.length === 0 ? [{ heading: null, text: '' }] : sections;
  return parts.map((section, index) => ({
    id: `doc:${document.id}:${String(index)}`,
    kind: 'document',
    boardId: null,
    targetId: document.id,
    ...(section.heading === null
      ? {}
      : {
          heading: section.heading,
          headingIndex: parts.slice(0, index).filter((item) => item.heading === section.heading)
            .length,
        }),
    title: section.heading === null ? title : `${title} › ${section.heading}`,
    text: section.text,
    type: 'document',
    tags,
    updatedAt: document.updatedAt,
    openTasks: analyzeDocument(section.text).openTasks,
  }));
}
