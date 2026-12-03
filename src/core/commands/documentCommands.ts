import { err, ok, type Result } from '../result';
import {
  DocumentFolderSchema,
  DocumentSchema,
  validate,
  wouldCreateCycle,
  type DocumentFolder,
  type DocumentFolderId,
  type DocumentId,
  type MarkdownDocument,
} from '../model';
import type { CommandEnvironment } from './environment';

/** Команды документов Markdown и папок их библиотеки (документ проекта, ADR 0014). */
export type DocumentCommand =
  | {
      readonly kind: 'createDocument';
      readonly folderId: DocumentFolderId | null;
      readonly title: string;
    }
  | {
      readonly kind: 'updateDocument';
      readonly documentId: DocumentId;
      readonly changes: {
        readonly title?: string;
        /** Отметки тегов: `{ id тега: true/false }` (ADR 0006). */
        readonly tags?: Readonly<Record<string, boolean>>;
        /** Значок в библиотеке; пустая строка — убрать (ADR 0016). */
        readonly icon?: string;
      };
    }
  | {
      readonly kind: 'moveDocument';
      readonly documentId: DocumentId;
      readonly folderId: DocumentFolderId | null;
    }
  /** В корзину. Текст остаётся в своём файле до очистки корзины. */
  | { readonly kind: 'deleteDocument'; readonly documentId: DocumentId }
  /** Из корзины; если папка тоже в корзине — документ переносится в корень библиотеки. */
  | { readonly kind: 'restoreDocument'; readonly documentId: DocumentId }
  | {
      readonly kind: 'createDocumentFolder';
      readonly parentId: DocumentFolderId | null;
      readonly name: string;
    }
  | {
      readonly kind: 'renameDocumentFolder';
      readonly folderId: DocumentFolderId;
      readonly name: string;
    }
  /** Значок папки; пустая строка — убрать (ADR 0016). */
  | {
      readonly kind: 'setDocumentFolderIcon';
      readonly folderId: DocumentFolderId;
      readonly icon: string;
    }
  | {
      readonly kind: 'moveDocumentFolder';
      readonly folderId: DocumentFolderId;
      readonly parentId: DocumentFolderId | null;
    }
  /** В корзину вместе со всем, что внутри. */
  | { readonly kind: 'deleteDocumentFolder'; readonly folderId: DocumentFolderId }
  | { readonly kind: 'restoreDocumentFolder'; readonly folderId: DocumentFolderId };

const KINDS: ReadonlySet<string> = new Set<DocumentCommand['kind']>([
  'createDocument',
  'updateDocument',
  'moveDocument',
  'deleteDocument',
  'restoreDocument',
  'createDocumentFolder',
  'renameDocumentFolder',
  'setDocumentFolderIcon',
  'moveDocumentFolder',
  'deleteDocumentFolder',
  'restoreDocumentFolder',
]);

export function isDocumentCommand(command: { readonly kind: string }): command is DocumentCommand {
  return KINDS.has(command.kind);
}

export function planDocument(
  command: Extract<DocumentCommand, { kind: 'createDocument' }>,
  environment: CommandEnvironment,
): Result<MarkdownDocument> {
  const now = environment.clock.now();
  return validate(DocumentSchema, {
    id: environment.ids.next(),
    title: command.title.trim(),
    folderId: command.folderId,
    // Пустые множества — сразу: иначе два устройства создали бы их одновременно (ADR 0006).
    tags: {},
    aliases: {},
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });
}

export function planDocumentFolder(
  command: Extract<DocumentCommand, { kind: 'createDocumentFolder' }>,
  environment: CommandEnvironment,
): Result<DocumentFolder> {
  const name = command.name.trim();
  if (name === '') return err('У папки должно быть название');
  const now = environment.clock.now();
  return validate(DocumentFolderSchema, {
    id: environment.ids.next(),
    name,
    parentId: command.parentId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });
}

/** Перенос папки: в себя и в своих потомков — нельзя; папка назначения должна существовать. */
export function checkFolderMove(
  folderId: DocumentFolderId,
  parentId: DocumentFolderId | null,
  parentOf: (id: DocumentFolderId) => DocumentFolderId | null | undefined,
): Result<true> {
  if (parentOf(folderId) === undefined) return err('Папка не найдена');
  if (parentId === null) return ok(true);
  if (parentOf(parentId) === undefined) return err('Папка назначения не найдена');
  if (wouldCreateCycle(folderId, parentId, parentOf))
    return err('Нельзя положить папку внутрь самой себя');
  return ok(true);
}
