import { useRef, useState } from 'react';
import { escapeMarkdown, type BoardElement, type FolderSaver, type RichNode } from '../../../core';
import { fragmentToRich } from '../../../data';
import { useEntityLinks, type BoardDirectory, type EntityLinks } from '../../../elements';
import { t } from '../../../i18n';
import { useMounted } from '../exportJob';
import { entityMarkdown } from './entityMarkdown';
import { buildMarkdownFolder, type MarkdownBoard } from './markdownFolder';

/** Что даёт доска для Markdown: все элементы, тексты и запись папки. */
export interface MarkdownSource {
  readonly elements: ReadonlyMap<string, BoardElement>;
  readonly richTextOf: (elementId: string) => readonly RichNode[] | null;
  readonly saveFolder: FolderSaver;
}

function markdownBoard(
  source: MarkdownSource,
  title: string,
  links: EntityLinks | null,
  boards: BoardDirectory | null,
): MarkdownBoard {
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
  };
}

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
  runtime: { readonly boards: BoardDirectory | null; readonly assets: MarkdownBoardAssets },
) {
  const [state, setState] = useState<MarkdownState>(IDLE);
  const links = useEntityLinks();
  const running = useRef(false);
  const isActive = useMounted();
  const run = async (): Promise<void> => {
    if (running.current) return;
    running.current = true;
    setState({ ...IDLE, busy: true });
    try {
      const board = markdownBoard(source, title, links, runtime.boards);
      const { folder, missing } = await buildMarkdownFolder(board, runtime.assets);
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
