import { folderLookup, isDocumentInTrash } from '../../../core';
import { documentTextOf, rewriteLinks, type OpenProject } from '../../../data';
import type { DocumentLibraryData } from '../library/useDocumentLibrary';

/**
 * Переписывает `[[старое]]` на `[[новое]]` во всех живых документах проекта — по одной
 * транзакции на документ. Возвращает число изменённых ссылок.
 */
export async function rewriteEverywhere(
  project: OpenProject,
  library: DocumentLibraryData,
  previous: string,
  next: string,
): Promise<number> {
  const lookup = folderLookup(library.folders);
  let count = 0;
  for (const document of library.documents) {
    if (isDocumentInTrash(document, lookup)) continue;
    const stored = await project.openText(document.id);
    count += rewriteLinks(documentTextOf(stored.doc), previous, next);
  }
  return count;
}
