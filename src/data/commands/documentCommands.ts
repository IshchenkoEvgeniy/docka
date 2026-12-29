import type * as Y from 'yjs';
import {
  DocumentFolderSchema,
  DocumentSchema,
  checkFolderMove,
  err,
  folderLookup,
  isFolderInTrash,
  normalizeLibraryIcon,
  normalizeName,
  ok,
  planDocument,
  planDocumentFolder,
  type CommandEnvironment,
  type CommandResult,
  type DocumentCommand,
  type DocumentFolderId,
  type Result,
} from '../../core';
import {
  DOCUMENTS_MAP,
  DOCUMENT_FOLDERS_MAP,
  readDocumentFolders,
  readDocuments,
} from '../projectDocument';
import { createRecord } from '../yjsRecords';
import { commit, prepareRecordPatch } from './recordPatch';

/** Команды библиотеки документов (ADR 0014). Каждая — одна транзакция документа проекта. */

type Command<K extends DocumentCommand['kind']> = Extract<DocumentCommand, { kind: K }>;

const documentsOf = (doc: Y.Doc) => doc.getMap<unknown>(DOCUMENTS_MAP);
const foldersOf = (doc: Y.Doc) => doc.getMap<unknown>(DOCUMENT_FOLDERS_MAP);
const NO_DOCUMENT = 'Документ не найден';
const NO_FOLDER = 'Папка не найдена';

function lookup(doc: Y.Doc) {
  return folderLookup(readDocumentFolders(doc).items);
}

/** Папка, в которую можно положить: существует и не в корзине. */
function checkTarget(doc: Y.Doc, folderId: DocumentFolderId | null): Result<true> {
  if (folderId === null) return ok(true);
  const folders = lookup(doc);
  if (folders.parentOf(folderId) === undefined) return err('Папка назначения не найдена');
  if (isFolderInTrash(folderId, folders)) return err('Папка назначения в корзине');
  return ok(true);
}

function apply(prepared: Result<() => void>, doc: Y.Doc): Result<CommandResult> {
  if (!prepared.ok) return prepared;
  commit(doc, [prepared.value]);
  return ok({});
}

function patchDocument(
  doc: Y.Doc,
  id: string,
  changes: Readonly<Record<string, unknown>>,
): Result<CommandResult> {
  return apply(prepareRecordPatch(documentsOf(doc), id, DocumentSchema, changes, NO_DOCUMENT), doc);
}

function patchFolder(
  doc: Y.Doc,
  id: string,
  changes: Readonly<Record<string, unknown>>,
): Result<CommandResult> {
  return apply(
    prepareRecordPatch(foldersOf(doc), id, DocumentFolderSchema, changes, NO_FOLDER),
    doc,
  );
}

function createDocument(
  doc: Y.Doc,
  command: Command<'createDocument'>,
  environment: CommandEnvironment,
): Result<CommandResult> {
  const target = checkTarget(doc, command.folderId);
  if (!target.ok) return target;
  const planned = planDocument(command, environment);
  if (!planned.ok) return planned;
  commit(doc, [() => documentsOf(doc).set(planned.value.id, createRecord(planned.value))]);
  return ok({ createdId: planned.value.id });
}

function createFolder(
  doc: Y.Doc,
  command: Command<'createDocumentFolder'>,
  environment: CommandEnvironment,
): Result<CommandResult> {
  const target = checkTarget(doc, command.parentId);
  if (!target.ok) return target;
  const planned = planDocumentFolder(command, environment);
  if (!planned.ok) return planned;
  commit(doc, [() => foldersOf(doc).set(planned.value.id, createRecord(planned.value))]);
  return ok({ createdId: planned.value.id });
}

function moveFolder(
  doc: Y.Doc,
  command: Command<'moveDocumentFolder'>,
  now: number,
): Result<CommandResult> {
  const allowed = checkFolderMove(command.folderId, command.parentId, lookup(doc).parentOf);
  if (!allowed.ok) return allowed;
  const target = checkTarget(doc, command.parentId);
  if (!target.ok) return target;
  return patchFolder(doc, command.folderId, { parentId: command.parentId, updatedAt: now });
}

/**
 * Переименование оставляет прежнее название псевдонимом: старые ссылки, в том числе
 * пришедшие с другого устройства позже, продолжают вести сюда (ADR 0014).
 */
function aliasesAfterRename(current: string, next: string): Record<string, boolean> {
  const aliases: Record<string, boolean> = { [next]: false };
  if (current.trim() !== '' && normalizeName(current) !== normalizeName(next))
    aliases[current] = true;
  return aliases;
}

function updateDocument(doc: Y.Doc, command: Command<'updateDocument'>, now: number) {
  const title = command.changes.title?.trim();
  const current = readDocuments(doc).items.find((item) => item.id === command.documentId);
  if (current === undefined) return err(NO_DOCUMENT);
  const renamed = title !== undefined && title !== current.title;
  // Такой знак закончил бы название внутри ссылки [[…]], и все ссылки на документ сломались бы.
  if (renamed && /[[\]#|]/.test(title)) return err('В названии нельзя знаки [ ] # |');
  const aliases = renamed ? aliasesAfterRename(current.title, title) : undefined;
  const { icon } = command.changes;
  return patchDocument(doc, current.id, {
    ...command.changes,
    title,
    aliases,
    icon: icon === undefined ? undefined : normalizeLibraryIcon(icon),
    updatedAt: now,
  });
}

/** Удалена ли папка, в которую вернётся запись из корзины: тогда запись уходит в корень. */
function parentInTrash(doc: Y.Doc, parent: DocumentFolderId | null): boolean {
  return parent !== null && isFolderInTrash(parent, lookup(doc));
}

function restoreDocument(doc: Y.Doc, command: Command<'restoreDocument'>, now: number) {
  const document = readDocuments(doc).items.find((item) => item.id === command.documentId);
  if (document === undefined) return err(NO_DOCUMENT);
  const moved = parentInTrash(doc, document.folderId) ? { folderId: null } : {};
  return patchDocument(doc, document.id, { deletedAt: null, updatedAt: now, ...moved });
}

function restoreFolder(doc: Y.Doc, command: Command<'restoreDocumentFolder'>, now: number) {
  const parent = lookup(doc).parentOf(command.folderId);
  if (parent === undefined) return err(NO_FOLDER);
  const moved = parentInTrash(doc, parent) ? { parentId: null } : {};
  return patchFolder(doc, command.folderId, { deletedAt: null, updatedAt: now, ...moved });
}

/** Выполняет команду библиотеки документов. Ошибка — ничего не изменено. */
export function executeDocumentCommand(
  doc: Y.Doc,
  command: DocumentCommand,
  environment: CommandEnvironment,
): Result<CommandResult> {
  const now = environment.clock.now();
  switch (command.kind) {
    case 'createDocument':
      return createDocument(doc, command, environment);
    case 'updateDocument':
      return updateDocument(doc, command, now);
    case 'moveDocument': {
      const target = checkTarget(doc, command.folderId);
      if (!target.ok) return target;
      return patchDocument(doc, command.documentId, { folderId: command.folderId, updatedAt: now });
    }
    case 'deleteDocument':
      return patchDocument(doc, command.documentId, { deletedAt: now, updatedAt: now });
    case 'restoreDocument':
      return restoreDocument(doc, command, now);
    case 'createDocumentFolder':
      return createFolder(doc, command, environment);
    case 'renameDocumentFolder': {
      const name = command.name.trim();
      if (name === '') return err('У папки должно быть название');
      return patchFolder(doc, command.folderId, { name, updatedAt: now });
    }
    case 'setDocumentFolderIcon':
      return patchFolder(doc, command.folderId, {
        icon: normalizeLibraryIcon(command.icon),
        updatedAt: now,
      });
    case 'moveDocumentFolder':
      return moveFolder(doc, command, now);
    case 'deleteDocumentFolder':
      return patchFolder(doc, command.folderId, { deletedAt: now, updatedAt: now });
    case 'restoreDocumentFolder':
      return restoreFolder(doc, command, now);
  }
}
