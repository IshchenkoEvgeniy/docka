import type { BoardId, DocumentId } from '../core';
import type { StoredDocument } from './documentStore';
import type { OpenProject } from './project';

/**
 * Чтение доски или текста «на минуту» (копия, поиск, экспорт): закрывается и при ошибке.
 * Открытое на экране остаётся открытым — документы считают своих пользователей.
 */
export async function withBoard<T>(
  project: OpenProject,
  id: BoardId,
  read: (board: StoredDocument) => T | Promise<T>,
): Promise<T> {
  const board = await project.openBoard(id);
  try {
    return await read(board);
  } finally {
    await project.closeBoard(id);
  }
}

export async function withText<T>(
  project: OpenProject,
  id: DocumentId,
  read: (text: StoredDocument) => T | Promise<T>,
): Promise<T> {
  const text = await project.openText(id);
  try {
    return await read(text);
  } finally {
    await project.closeText(id);
  }
}
