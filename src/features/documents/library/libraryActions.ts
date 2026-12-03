import type * as Y from 'yjs';
import type {
  CommandEnvironment,
  DocumentCommand,
  DocumentFolderId,
  DocumentId,
} from '../../../core';
import { executeProjectCommand } from '../../../data';
import { t } from '../../../i18n';

/** Действия библиотеки документов: команды и понятная ошибка вместо молчания. */
export interface LibraryActions {
  /** Выполняет команду; ошибка — в журнал и сообщением, результат — текст ошибки или null. */
  readonly run: (command: DocumentCommand) => string | null;
  /**
   * Новый документ. По умолчанию без названия (показывается «Без названия»): тогда первое
   * название не становится псевдонимом, общим для всех новых документов.
   */
  readonly createDocument: (folderId: DocumentFolderId | null, title?: string) => DocumentId | null;
  readonly createFolder: (parentId: DocumentFolderId | null, name: string) => string | null;
  /** Новая папка; id или null — не создана (сообщение показано). */
  readonly createFolderId: (
    parentId: DocumentFolderId | null,
    name: string,
  ) => DocumentFolderId | null;
}

export function createLibraryActions(
  projectDoc: Y.Doc,
  environment: CommandEnvironment,
  notify: (message: string) => void,
): LibraryActions {
  const execute = (command: DocumentCommand) => {
    const result = executeProjectCommand(projectDoc, command, environment);
    if (!result.ok) {
      console.error('Команда библиотеки документов не выполнена', command.kind, result.error);
      notify(t('documents.library.failed', { error: result.error }));
    }
    return result;
  };
  return {
    run: (command) => {
      const result = execute(command);
      return result.ok ? null : result.error;
    },
    createDocument: (folderId, title = '') => {
      const result = execute({ kind: 'createDocument', folderId, title });
      return result.ok && result.value.createdId !== undefined
        ? (result.value.createdId as DocumentId) // createDocument возвращает id документа
        : null;
    },
    createFolder: (parentId, name) => {
      const result = execute({ kind: 'createDocumentFolder', parentId, name });
      return result.ok ? null : result.error;
    },
    createFolderId: (parentId, name) => {
      const result = execute({ kind: 'createDocumentFolder', parentId, name });
      return result.ok && result.value.createdId !== undefined
        ? (result.value.createdId as DocumentFolderId) // команда создаёт id папки
        : null;
    },
  };
}
