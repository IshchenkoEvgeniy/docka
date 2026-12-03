import type * as Y from 'yjs';
import type { BoardId } from '../../core';
import {
  fragmentToRich,
  readBoards,
  readDocuments,
  readElements,
  readEntities,
  textOf,
  type OpenProject,
} from '../../data';
import { boardMarkdown } from '../export';

/** Ссылка `[[…]]` на запись проекта по id; пусто — записи нет. */
function nameLink(names: ReadonlyMap<string, string>, id: string, embed = ''): string {
  const name = names.get(id);
  return name === undefined || name.trim() === '' ? '' : `[[${name}${embed}]]`;
}

function namesOf(projectDoc: Y.Doc) {
  const pairs = <T extends { id: string }>(items: readonly T[], name: (item: T) => string) =>
    new Map(items.map((item) => [item.id, name(item)]));
  return {
    entities: pairs(readEntities(projectDoc).items, (item) => item.name),
    boards: pairs(readBoards(projectDoc).items, (item) => item.title),
    documents: pairs(readDocuments(projectDoc).items, (item) => item.title),
  };
}

/**
 * «Собрать доску в документ» (ТЗ, раздел 6А): Markdown доски тем же построителем, что экспорт
 * (ADR 0012), но картинки ссылаются на файлы проекта, а сущности, доски и документы — ссылки
 * `[[…]]`. Доска не меняется.
 */
export async function collectBoard(
  project: OpenProject,
  boardId: BoardId,
): Promise<{ readonly title: string; readonly markdown: string }> {
  const projectDoc = project.projectDoc.doc;
  const names = namesOf(projectDoc);
  const board = await project.openBoard(boardId);
  const title = names.boards.get(boardId) ?? '';
  const elements = new Map(
    readElements(board.doc)
      .items.filter((element) => element.deletedAt === null)
      .map((element) => [element.id, element]),
  );
  const built = boardMarkdown({
    title,
    elements,
    richTextOf: (id) => {
      const fragment = textOf(board.doc, id);
      return fragment === null ? null : fragmentToRich(fragment);
    },
    entity: (entityId) => nameLink(names.entities, entityId),
    board: (id) => nameLink(names.boards, id),
    document: (id, blockId) =>
      blockId === null
        ? nameLink(names.documents, id)
        : `!${nameLink(names.documents, id, `#^${blockId}`)}`,
  });
  // В документе проекта файлы не копируются: ссылки ведут прямо в assets/ проекта.
  let markdown = built.markdown;
  for (const { asset, path } of built.assets)
    markdown = markdown
      .split(`<${path}>`)
      .join(`assets/${asset}`)
      .split(path)
      .join(`assets/${asset}`);
  return { title, markdown };
}
