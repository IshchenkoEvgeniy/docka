import MiniSearch from 'minisearch';
import * as Y from 'yjs';
import {
  hasTag,
  searchTerm,
  tokenize,
  type BoardId,
  type MarkdownDocument,
  type Tag,
} from '../../core';
import { documentTextOf, type OpenProject } from '../../data';
import { documentDocs, liveDocuments } from './documentDocs';
import { boardDocs, elementDocs, entityDocs, liveBoardIds, type SearchDoc } from './searchDocs';

/** Фильтры поиска (ТЗ, раздел 7): тип, тег, доска, дата изменения, невыполненные задачи. */
export interface SearchFilters {
  readonly type: string | null;
  /** Имя тега (с вложенными). */
  readonly tag: string | null;
  readonly boardId: string | null;
  /** Изменено не раньше этого момента; null — когда угодно. */
  readonly since: number | null;
  readonly openTasks: boolean;
}

export const NO_FILTERS: SearchFilters = {
  type: null,
  tag: null,
  boardId: null,
  since: null,
  openTasks: false,
};

const MAX_RESULTS = 60;

function hasFilters(filters: SearchFilters): boolean {
  return Object.values(filters).some((value) => value !== null && value !== false);
}

function matches(doc: SearchDoc, filters: SearchFilters, tags: ReadonlyMap<string, Tag>): boolean {
  if (filters.type !== null && doc.type !== filters.type) return false;
  if (filters.boardId !== null && doc.boardId !== filters.boardId) return false;
  if (filters.since !== null && doc.updatedAt < filters.since) return false;
  if (filters.openTasks && doc.openTasks === 0) return false;
  return filters.tag === null || hasTag(doc.tags, filters.tag, tags);
}

/** Индекс в памяти: MiniSearch по заголовку и тексту, записи — в своей карте по id. */
export interface DocIndex {
  readonly replace: (old: readonly string[], docs: readonly SearchDoc[]) => string[];
  readonly search: (
    query: string,
    filters: SearchFilters,
    tags: ReadonlyMap<string, Tag>,
  ) => SearchDoc[];
}

export function createDocIndex(): DocIndex {
  const docs = new Map<string, SearchDoc>();
  const mini = new MiniSearch<SearchDoc>({
    fields: ['title', 'text'],
    tokenize,
    processTerm: (term) => searchTerm(term) ?? false,
    searchOptions: { prefix: true, fuzzy: 0.2, boost: { title: 2 }, combineWith: 'AND' },
  });
  return {
    replace: (old, next) => {
      const gone = old.filter((id) => docs.delete(id));
      mini.discardAll(gone);
      mini.addAll(next);
      for (const doc of next) docs.set(doc.id, doc);
      return next.map((doc) => doc.id);
    },
    search: (query, filters, tags) => {
      const text = query.trim();
      if (text === '' && !hasFilters(filters)) return [];
      const docOf = (id: unknown) => docs.get(String(id));
      return mini
        .search(text === '' ? MiniSearch.wildcard : text, {
          filter: (result) => {
            const doc = docOf(result.id);
            return doc !== undefined && matches(doc, filters, tags);
          },
        })
        .slice(0, MAX_RESULTS)
        .flatMap((result) => {
          const doc = docOf(result.id);
          return doc === undefined ? [] : [doc];
        });
    },
  };
}

export interface SearchIndex {
  /** Перечитывает изменившиеся доски, документы и сущности; первый раз — весь проект. */
  readonly refresh: () => Promise<void>;
  readonly search: DocIndex['search'];
}

/** Версия документа доски: при совпадении доска не перечитывается. */
const versionOf = (doc: Y.Doc) => Y.encodeStateVector(doc).join(',');

/** Записи поиска одного документа или доски и версия, по которой их перечитывают. */
interface Indexed {
  readonly ids: Map<string, string[]>;
  readonly versions: Map<string, string>;
}

/** Убирает из индекса доски или документы, которых больше нет. */
function dropMissing(index: DocIndex, indexed: Indexed, live: readonly string[]): void {
  for (const [id, ids] of indexed.ids)
    if (!live.includes(id)) {
      index.replace(ids, []);
      indexed.ids.delete(id);
      indexed.versions.delete(id);
    }
}

/** Документ Markdown перечитывается, только если изменился его текст или запись (ADR 0014). */
async function refreshDocument(
  project: OpenProject,
  index: DocIndex,
  indexed: Indexed,
  document: MarkdownDocument,
): Promise<void> {
  const wasOpen = project.openTextIds().includes(document.id);
  const stored = await project.openText(document.id);
  const version = `${versionOf(stored.doc)}|${String(document.updatedAt)}`;
  if (indexed.versions.get(document.id) !== version) {
    const docs = documentDocs(
      project.projectDoc.doc,
      document,
      documentTextOf(stored.doc).toJSON(),
    );
    indexed.ids.set(document.id, index.replace(indexed.ids.get(document.id) ?? [], docs));
    indexed.versions.set(document.id, version);
  }
  if (!wasOpen) await project.closeText(document.id);
}

/**
 * Поиск по проекту (ADR 0006): доски и документы загружаются по одному; не открытые —
 * закрываются после чтения; при следующем обновлении перечитываются только изменившиеся.
 */
export function createSearchIndex(project: OpenProject): SearchIndex {
  const index = createDocIndex();
  const boardIds = new Map<string, string[]>();
  const versions = new Map<string, string>();
  const documents: Indexed = { ids: new Map(), versions: new Map() };
  let projectIds: string[] = [];
  const refreshBoard = async (boardId: BoardId): Promise<void> => {
    const wasOpen = project.openBoardIds().includes(boardId);
    const board = await project.openBoard(boardId);
    const version = versionOf(board.doc);
    if (versions.get(boardId) !== version) {
      boardIds.set(
        boardId,
        index.replace(boardIds.get(boardId) ?? [], elementDocs(board.doc, boardId)),
      );
      versions.set(boardId, version);
    }
    if (!wasOpen) await project.closeBoard(boardId);
  };
  return {
    refresh: async () => {
      const doc = project.projectDoc.doc;
      projectIds = index.replace(projectIds, [...boardDocs(doc), ...entityDocs(doc)]);
      const live = liveBoardIds(doc);
      dropMissing(index, { ids: boardIds, versions }, live);
      for (const boardId of live) {
        try {
          await refreshBoard(boardId);
        } catch (error: unknown) {
          console.error('Доска не прочитана для поиска', error);
        }
      }
      const liveDocs = liveDocuments(doc);
      dropMissing(
        index,
        documents,
        liveDocs.map((document) => document.id),
      );
      for (const document of liveDocs) {
        try {
          await refreshDocument(project, index, documents, document);
        } catch (error: unknown) {
          console.error('Документ не прочитан для поиска', error);
        }
      }
    },
    search: index.search,
  };
}
