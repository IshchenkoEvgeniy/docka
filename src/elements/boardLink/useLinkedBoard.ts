import { useCallback, useSyncExternalStore } from 'react';
import type { LegendStatus } from '../../core';
import { useElementRuntime } from '../runtime';

const noSubscribe = () => () => undefined;

export type LinkedBoardState = 'missing' | 'deleted' | 'ready';

/** Доска карточки: каждое поле — отдельный снимок, чтобы карточка обновлялась только при его смене. */
export function useLinkedBoard(boardId: string) {
  const { boards } = useElementRuntime();
  const subscribe = boards?.subscribe ?? noSubscribe;
  const getTitle = useCallback(() => boards?.get(boardId)?.title ?? '', [boards, boardId]);
  const getState = useCallback((): LinkedBoardState => {
    const board = boards?.get(boardId) ?? null;
    return board === null ? 'missing' : board.deleted ? 'deleted' : 'ready';
  }, [boards, boardId]);
  const getSectionStatus = useCallback(
    (): LegendStatus | null => boards?.get(boardId)?.status ?? null,
    [boards, boardId],
  );
  const getFoundation = useCallback(
    () => boards?.get(boardId)?.foundation ?? false,
    [boards, boardId],
  );
  return {
    title: useSyncExternalStore(subscribe, getTitle),
    status: useSyncExternalStore(subscribe, getState),
    /** Статус секции карты развития (ADR 0017). */
    sectionStatus: useSyncExternalStore(subscribe, getSectionStatus),
    foundation: useSyncExternalStore(subscribe, getFoundation),
  };
}
