import type { DocumentFolderId, DocumentId, MarkdownDocument } from '../../../core';
import { LOCAL_ORIGIN, documentTextOf } from '../../../data';
import { t } from '../../../i18n';
import { documentLabel } from '../library/libraryMenus';
import type { DocumentsSession } from '../useDocuments';

/** Независимая копия документа: новая запись в той же папке и тот же текст. */
export async function duplicateDocument(
  session: DocumentsSession,
  document: MarkdownDocument,
): Promise<DocumentId | null> {
  const title = t('documents.copyTitle', { title: documentLabel(document) });
  const id = session.actions.createDocument(document.folderId, title);
  if (id === null) return null;
  const source = await session.project.openText(document.id);
  const copy = await session.project.openText(id);
  const text = documentTextOf(source.doc).toJSON();
  copy.doc.transact(() => {
    documentTextOf(copy.doc).insert(0, text);
  }, LOCAL_ORIGIN);
  return id;
}

/** Новый документ с готовым текстом («Собрать доску в документ»). */
export async function createDocumentWithText(
  session: DocumentsSession,
  title: string,
  markdown: string,
  folderId: DocumentFolderId | null = null,
): Promise<DocumentId | null> {
  const id = session.actions.createDocument(folderId, title);
  if (id === null) return null;
  const stored = await session.project.openText(id);
  stored.doc.transact(() => {
    documentTextOf(stored.doc).insert(0, markdown.replace(/\r\n?/g, '\n'));
  }, LOCAL_ORIGIN);
  return id;
}
