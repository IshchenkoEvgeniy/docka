import { z } from 'zod';
import {
  DocumentFolderIdSchema,
  DocumentIdSchema,
  TimestampSchema,
  type DocumentFolderId,
  type Timestamp,
} from './ids';
import { TagSetSchema } from './tag';
import { isBoardInTrash } from './trash';

/**
 * Документы Markdown (ТЗ, раздел 6А; ADR 0014). Запись документа и папки — в документе проекта,
 * текст — в отдельном Yjs-документе документа (`Y.Text` с именем DOCUMENT_TEXT).
 */

/** Имя корневого `Y.Text` с текстом Markdown в документе документа. */
export const DOCUMENT_TEXT = 'body';

/**
 * Значок документа или папки в библиотеке (ADR 0016): один символ, обычно эмодзи.
 * Пустая строка — значка нет (показывается обычный). Поле необязательное и добавлено без смены
 * версии формата: старое приложение его не показывает, но и не стирает.
 */
export const LibraryIconSchema = z.string().max(32);

/** Первый видимый символ введённого текста: эмодзи из нескольких кодовых точек — целиком. */
export function normalizeLibraryIcon(input: string): string {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  for (const { segment } of segmenter.segment(input.trim())) return segment.slice(0, 32);
  return '';
}

export const DocumentSchema = z.object({
  id: DocumentIdSchema,
  title: z.string().max(200),
  /** null — корень библиотеки. Папки не связаны с досками. */
  folderId: DocumentFolderIdSchema.nullable(),
  tags: TagSetSchema,
  /** Прежние названия и псевдонимы: `{ название: true/false }` — по ним тоже находят ссылки. */
  aliases: z.record(z.string().max(200), z.boolean()),
  icon: LibraryIconSchema.optional(),
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
  /** Момент удаления в корзину; null — не удалён. */
  deletedAt: TimestampSchema.nullable(),
});
export type MarkdownDocument = z.infer<typeof DocumentSchema>;

export const DocumentFolderSchema = z.object({
  id: DocumentFolderIdSchema,
  name: z.string().max(200),
  parentId: DocumentFolderIdSchema.nullable(),
  icon: LibraryIconSchema.optional(),
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
  /** Удалённая папка прячет вложенные папки и документы вместе с собой. */
  deletedAt: TimestampSchema.nullable(),
});
export type DocumentFolder = z.infer<typeof DocumentFolderSchema>;

export interface FolderLookup {
  readonly parentOf: (id: DocumentFolderId) => DocumentFolderId | null | undefined;
  readonly deletedAtOf: (id: DocumentFolderId) => Timestamp | null | undefined;
}

export function folderLookup(folders: readonly DocumentFolder[]): FolderLookup {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  return {
    parentOf: (id) => byId.get(id)?.parentId,
    deletedAtOf: (id) => byId.get(id)?.deletedAt,
  };
}

/** Папка в корзине — удалена она сама или папка выше. */
export function isFolderInTrash(folderId: DocumentFolderId, lookup: FolderLookup): boolean {
  return isBoardInTrash(folderId, lookup.parentOf, lookup.deletedAtOf);
}

/** Документ в корзине — удалён он сам или его папка (или папка выше). */
export function isDocumentInTrash(document: MarkdownDocument, lookup: FolderLookup): boolean {
  if (document.deletedAt !== null) return true;
  return document.folderId !== null && isFolderInTrash(document.folderId, lookup);
}
