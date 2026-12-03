import {
  folderLookup,
  isFolderInTrash,
  wouldCreateCycle,
  type DocumentCommand,
  type DocumentFolder,
  type DocumentFolderId,
  type DocumentId,
} from '../../../core';

/** Перенос документов и папок библиотеки перетаскиванием (ADR 0016). */

/** Что тащат: документ или папку и где они лежат сейчас. */
export type DragItem =
  | {
      readonly kind: 'document';
      readonly id: DocumentId;
      readonly folderId: DocumentFolderId | null;
    }
  | {
      readonly kind: 'folder';
      readonly id: DocumentFolderId;
      readonly parentId: DocumentFolderId | null;
    };

/** Атрибут места, куда можно бросить: id папки или пустая строка — корень библиотеки. */
export const DROP_ATTRIBUTE = 'data-drop-folder';

/** Папка из значения атрибута: пустая строка — корень. */
export function dropFolderOf(value: string): DocumentFolderId | null {
  return value === '' ? null : (value as DocumentFolderId); // атрибут ставят строки с id папки
}

/**
 * Команда переноса или null, если бросать сюда нечего: то же место, папка в корзине,
 * папка в саму себя или в свою вложенную.
 */
export function dropCommand(
  item: DragItem,
  target: DocumentFolderId | null,
  folders: readonly DocumentFolder[],
): DocumentCommand | null {
  const lookup = folderLookup(folders);
  if (target !== null && (lookup.parentOf(target) === undefined || isFolderInTrash(target, lookup)))
    return null;
  if (item.kind === 'document') {
    if (item.folderId === target) return null;
    return { kind: 'moveDocument', documentId: item.id, folderId: target };
  }
  if (item.parentId === target || item.id === target) return null;
  if (target !== null && wouldCreateCycle(item.id, target, lookup.parentOf)) return null;
  return { kind: 'moveDocumentFolder', folderId: item.id, parentId: target };
}
