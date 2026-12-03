import type * as Y from 'yjs';
import { isTrashExpired, type DocumentFolderId, type DocumentId, type Timestamp } from '../core';
import {
  DOCUMENTS_MAP,
  DOCUMENT_FOLDERS_MAP,
  readDocumentFolders,
  readDocuments,
} from './projectDocument';
import { PURGE_ORIGIN } from './trashPurge';

/** Папки, которые лежат в корзине дольше 30 дней, вместе со всеми вложенными. */
function expiredFolders(doc: Y.Doc, now: Timestamp): Set<DocumentFolderId> {
  const folders = readDocumentFolders(doc).items;
  const purged = new Set(
    folders.filter((folder) => isTrashExpired(folder.deletedAt, now)).map((folder) => folder.id),
  );
  let grew = purged.size > 0;
  while (grew) {
    grew = false;
    for (const folder of folders) {
      if (folder.parentId !== null && purged.has(folder.parentId) && !purged.has(folder.id)) {
        purged.add(folder.id);
        grew = true;
      }
    }
  }
  return purged;
}

/**
 * Окончательное удаление из корзины документов и папок старше 30 дней (ADR 0014): и тех, что
 * удалены сами, и тех, что лежат в удалённой папке. Возвращает id удалённых документов —
 * их файлы текста в папке своего устройства удаляет проект.
 */
export function purgeDocuments(doc: Y.Doc, now: Timestamp): DocumentId[] {
  const folders = expiredFolders(doc, now);
  const documents = readDocuments(doc)
    .items.filter(
      (document) =>
        isTrashExpired(document.deletedAt, now) ||
        (document.folderId !== null && folders.has(document.folderId)),
    )
    .map((document) => document.id);
  if (folders.size === 0 && documents.length === 0) return [];
  doc.transact(() => {
    folders.forEach((id) => {
      doc.getMap(DOCUMENT_FOLDERS_MAP).delete(id);
    });
    documents.forEach((id) => {
      doc.getMap(DOCUMENTS_MAP).delete(id);
    });
  }, PURGE_ORIGIN);
  return documents;
}
