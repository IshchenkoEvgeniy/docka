import type * as Y from 'yjs';
import {
  escapeMarkdown,
  markdownPath,
  type BoardId,
  type DocumentId,
  type FolderFile,
} from '../../core';
import {
  documentTextOf,
  entityTextOf,
  fragmentToRich,
  readBoards,
  readDocumentFolders,
  readDocuments,
  readElements,
  readEntities,
  readEntityTypes,
  readProjectName,
  textOf,
  type AssetStore,
  type OpenProject,
} from '../../data';
import { t } from '../../i18n';
import {
  boardMarkdown,
  createAssetPaths,
  entityMarkdown,
  readAssetBytes,
  safeFileName,
  type AssetPaths,
  type MarkdownFolder,
} from '../export';
import { projectFiles, relativePath } from './projectFiles';

const encoder = new TextEncoder();
/** Файлы проекта в тексте документа (ADR 0014): `assets/<sha256>.<ext>`. */
const DOCUMENT_ASSET = /assets\/([0-9a-f]{64}\.[a-z0-9]{1,5})/g;

interface ProjectExport {
  readonly project: OpenProject;
  readonly paths: AssetPaths;
  readonly titles: ReadonlyMap<string, string>;
  /** Файлы досок и документов по id из карточек (там id — простая строка). */
  readonly boardPaths: ReadonlyMap<string, string>;
  readonly documentPaths: ReadonlyMap<string, string>;
}

/** Ссылка Markdown на другой файл папки — работает и в GitHub, и в Obsidian. */
function fileLink(label: string, from: string, to: string | undefined): string {
  return to === undefined
    ? ''
    : `[${escapeMarkdown(label)}](${markdownPath(relativePath(from, to))})`;
}

/**
 * Карточка документа — ссылка на его файл; карточка блока — вставка Obsidian `![[файл#^метка]]`
 * (метка `^id` есть в тексте документа). Документ в корзине не экспортируется — ссылки нет.
 */
function documentLink(job: ProjectExport, from: string, id: string, blockId: string | null) {
  const target = job.documentPaths.get(id);
  if (target === undefined) return '';
  if (blockId === null) return fileLink(job.titles.get(id) ?? '', from, target);
  const fileName = target.slice(target.lastIndexOf('/') + 1).replace(/\.md$/, '');
  return `![[${fileName}#^${blockId}]]`;
}

function entitySource(projectDoc: Y.Doc, paths: AssetPaths) {
  return {
    entities: new Map(readEntities(projectDoc).items.map((entity) => [entity.id, entity])),
    types: new Map(readEntityTypes(projectDoc).items.map((type) => [type.id, type])),
    longText: (entityId: string, fieldId: string) => {
      const fragment = entityTextOf(projectDoc, entityId, fieldId);
      return fragment === null ? null : fragmentToRich(fragment);
    },
    asset: (asset: string, name: string) => (asset === '' ? '' : paths.pathOf(asset, name)),
  };
}

/** Доска файлом: ссылки на доски и документы ведут на их файлы в той же папке. */
async function boardFile(job: ProjectExport, boardId: BoardId, path: string): Promise<FolderFile> {
  const { project, titles } = job;
  const wasOpen = project.openBoardIds().includes(boardId);
  const board = await project.openBoard(boardId);
  const entities = entitySource(project.projectDoc.doc, job.paths);
  const { markdown } = boardMarkdown(
    {
      title: titles.get(boardId) ?? '',
      elements: new Map(readElements(board.doc).items.map((element) => [element.id, element])),
      richTextOf: (id) => {
        const fragment = textOf(board.doc, id);
        return fragment === null ? null : fragmentToRich(fragment);
      },
      entity: (entityId) => entityMarkdown(entityId, entities),
      board: (id) =>
        fileLink(
          t('export.markdown.board', { title: titles.get(id) ?? '' }),
          path,
          job.boardPaths.get(id),
        ),
      document: (id, blockId) => documentLink(job, path, id, blockId),
    },
    job.paths,
  );
  if (!wasOpen) await project.closeBoard(boardId);
  return { path, bytes: encoder.encode(markdown) };
}

/** Документ файлом как есть; ссылки на файлы проекта — на копии в общей папке assets/. */
async function documentFile(job: ProjectExport, id: DocumentId, path: string): Promise<FolderFile> {
  const { project } = job;
  const wasOpen = project.openTextIds().includes(id);
  const stored = await project.openText(id);
  const text = documentTextOf(stored.doc)
    .toJSON()
    .replace(DOCUMENT_ASSET, (_whole, asset: string) =>
      relativePath(path, job.paths.pathOf(asset, asset)),
    );
  if (!wasOpen) await project.closeText(id);
  return { path, bytes: encoder.encode(text) };
}

/**
 * Весь проект папкой Markdown (ТЗ, раздел 9; ADR 0012): файл на доску, документы по папкам
 * библиотеки, картинки — один раз в общей assets/. Корзина не экспортируется.
 */
export async function buildProjectMarkdown(
  project: OpenProject,
  assets: AssetStore | null,
): Promise<MarkdownFolder> {
  const projectDoc = project.projectDoc.doc;
  const boards = readBoards(projectDoc).items;
  const documents = readDocuments(projectDoc).items;
  const untitled = t('documents.untitled');
  const files = projectFiles(boards, documents, readDocumentFolders(projectDoc).items, untitled);
  const titles = new Map<string, string>([
    ...boards.map((board): [string, string] => [board.id, board.title || untitled]),
    ...documents.map((document): [string, string] => [document.id, document.title || untitled]),
  ]);
  const job: ProjectExport = {
    project,
    paths: createAssetPaths(),
    titles,
    boardPaths: new Map(files.boards),
    documentPaths: new Map(files.documents),
  };
  const result: FolderFile[] = [];
  for (const [boardId, path] of files.boards) result.push(await boardFile(job, boardId, path));
  for (const [id, path] of files.documents) result.push(await documentFile(job, id, path));
  let missing = 0;
  for (const { asset, path } of job.paths.list()) {
    const bytes = assets === null ? null : await readAssetBytes(assets, asset);
    if (bytes === null) missing++;
    else result.push({ path, bytes });
  }
  const name = safeFileName(readProjectName(projectDoc, project.meta.name), 'Doska');
  return { folder: { name, files: result }, missing };
}
