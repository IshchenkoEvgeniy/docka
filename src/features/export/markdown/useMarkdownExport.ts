import { useRef, useState } from 'react';
import { escapeMarkdown, type BoardElement, type FolderSaver, type RichNode } from '../../../core';
import { fragmentToRich } from '../../../data';
import {
  useEntityLinks,
  type BoardDirectory,
  type DocumentDirectory,
  type EntityLinks,
} from '../../../elements';
import { t } from '../../../i18n';
import { useMounted } from '../exportJob';
import { entityMarkdown } from './entityMarkdown';
import { buildMarkdownFolder, type MarkdownBoard, type MarkdownFolder } from './markdownFolder';

/** Что даёт доска для Markdown: все элементы, тексты и запись папки. */
export interface MarkdownSource {
  readonly elements: ReadonlyMap<string, BoardElement>;
  readonly richTextOf: (elementId: string) => readonly RichNode[] | null;
  readonly saveFolder: FolderSaver;
  /** Весь проект папкой; null — доска вне проекта. */
  readonly buildProject: (() => Promise<MarkdownFolder>) | null;
}

/** Карточка документа в Markdown: ссылка Obsidian или вставка блока. */
function documentLink(documents: DocumentDirectory | null) {
  return (documentId: string, blockId: string | null): string => {
    const entry = documents?.get(documentId) ?? null;
    if (entry === null || entry.deleted) return '';
    const title = entry.title.trim() === '' ? t('documents.untitled') : entry.title;
    return blockId === null ? `[[${title}]]` : `![[${title}#^${blockId}]]`;
  };
}

function markdownBoard(
  source: MarkdownSource,
  title: string,
  links: EntityLinks | null,
  directories: {
    readonly boards: BoardDirectory | null;
    readonly documents: DocumentDirectory | null;
  },
): MarkdownBoard {
  const { boards } = directories;
  return {
    title,
    elements: source.elements,
    richTextOf: source.richTextOf,
    entity: (entityId, asset) =>
      links === null
        ? ''
        : entityMarkdown(entityId, {
            entities: links.directory.entities.getSnapshot(),
            types: links.directory.types.getSnapshot(),
            longText: (id, fieldId) => {
              const fragment = links.directory.textOf(id, fieldId);
              return fragment === null ? null : fragmentToRich(fragment);
            },
            asset,
          }),
    board: (boardId) => {
      const board = boards?.get(boardId) ?? null;
      return board === null || board.deleted
        ? ''
        : escapeMarkdown(t('export.markdown.board', { title: board.title }));
    },
    document: documentLink(directories.documents),
  };
}

/** Что экспортировать: открытую доску или весь проект (шаг 7.3б). */
export type MarkdownScope = 'board' | 'project';

interface MarkdownState {
  readonly busy: boolean;
  readonly error: string | null;
  readonly saved: boolean;
  readonly missing: number;
}

const IDLE: MarkdownState = { busy: false, error: null, saved: false, missing: 0 };

export function useMarkdownExport(
  source: MarkdownSource,
  title: string,
  runtime: {
    readonly boards: BoardDirectory | null;
    readonly documents: DocumentDirectory | null;
    readonly assets: MarkdownBoardAssets;
  },
) {
  const [state, setState] = useState<MarkdownState>(IDLE);
  const links = useEntityLinks();
  const running = useRef(false);
  const isActive = useMounted();
  const run = async (scope: MarkdownScope): Promise<void> => {
    if (running.current) return;
    running.current = true;
    setState({ ...IDLE, busy: true });
    try {
      const build = source.buildProject;
      const { folder, missing } =
        scope === 'project' && build !== null
          ? await build()
          : await buildMarkdownFolder(markdownBoard(source, title, links, runtime), runtime.assets);
      const saved = isActive() && (await source.saveFolder(folder));
      if (isActive()) setState({ ...IDLE, saved, missing: saved ? missing : 0 });
    } catch (failure: unknown) {
      console.error('Экспорт Markdown не выполнен', failure);
      if (isActive())
        setState({
          ...IDLE,
          error: failure instanceof Error ? failure.message : t('export.markdown.failed'),
        });
    } finally {
      running.current = false;
    }
  };
  return { ...state, run };
}

type MarkdownBoardAssets = Parameters<typeof buildMarkdownFolder>[1];
