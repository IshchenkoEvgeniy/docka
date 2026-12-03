import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { DocumentCommand, DocumentFolder, DocumentFolderId } from '../../../core';
import { DROP_ATTRIBUTE, dropCommand, dropFolderOf, type DragItem } from './libraryDrop';

/**
 * Перенос строк библиотеки мышью и стилусом (ADR 0016). Палец двигает список прокруткой,
 * поэтому на телефоне перенос — пунктом «Переместить в…».
 */

/** Сдвиг указателя, после которого нажатие становится переносом, а не щелчком. */
const DRAG_THRESHOLD_PX = 5;
/** Сколько держать над закрытой папкой, чтобы она раскрылась. */
const EXPAND_DELAY_MS = 600;

export interface LibraryDragState {
  readonly label: string;
  readonly icon: 'folder' | 'document';
  readonly x: number;
  readonly y: number;
  /** Куда упадёт: папка, null — корень, undefined — бросить сюда нельзя. */
  readonly target: DocumentFolderId | null | undefined;
}

interface DragOptions {
  readonly folders: readonly DocumentFolder[];
  readonly run: (command: DocumentCommand) => string | null;
  readonly expand: (folderId: DocumentFolderId) => void;
}

/** Место под указателем: ближайший элемент с атрибутом места. */
function placeAt(x: number, y: number): DocumentFolderId | null | undefined {
  const place = document.elementFromPoint(x, y)?.closest(`[${DROP_ATTRIBUTE}]`);
  const value = place?.getAttribute(DROP_ATTRIBUTE);
  return value === null || value === undefined ? undefined : dropFolderOf(value);
}

/** Щелчок, который браузер пришлёт после отпускания, не должен открыть документ. */
function swallowNextClick(): void {
  const swallow = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => {
    window.removeEventListener('click', swallow, { capture: true });
  }, 0);
}

/** Слушает указатель и Escape до конца жеста; возвращает отписку. */
function listenPointer(
  move: (event: PointerEvent) => void,
  finish: (drop: boolean) => void,
): () => void {
  const up = () => {
    finish(true);
  };
  const cancel = () => {
    finish(false);
  };
  const key = (event: KeyboardEvent) => {
    if (event.key === 'Escape') finish(false);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('keydown', key);
  return () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', key);
  };
}

/** Раскрытие закрытой папки, над которой задержали перенос. */
function useHoverExpand(expand: (folderId: DocumentFolderId) => void) {
  const timer = useRef<{ folder: DocumentFolderId; id: ReturnType<typeof setTimeout> } | null>(
    null,
  );
  const clear = () => {
    if (timer.current !== null) clearTimeout(timer.current.id);
    timer.current = null;
  };
  useEffect(() => clear, []);
  const hover = (folder: DocumentFolderId | null | undefined) => {
    if (folder === timer.current?.folder) return;
    clear();
    if (folder === null || folder === undefined) return;
    const id = setTimeout(() => {
      expand(folder);
    }, EXPAND_DELAY_MS);
    timer.current = { folder, id };
  };
  return { hover, clear };
}

export function useLibraryDrag({ folders, run, expand }: DragOptions) {
  const [drag, setDrag] = useState<LibraryDragState | null>(null);
  const cleanup = useRef<(() => void) | null>(null);
  const hoverExpand = useHoverExpand(expand);
  useEffect(() => () => cleanup.current?.(), []);

  const begin = (item: DragItem, label: string, event: ReactPointerEvent) => {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    const start = { x: event.clientX, y: event.clientY };
    const icon = item.kind;
    let current: LibraryDragState | null = null;
    const finish = (drop: boolean) => {
      cleanup.current?.();
      hoverExpand.clear();
      setDrag(null);
      if (current === null) return;
      swallowNextClick();
      if (!drop || current.target === undefined) return;
      const command = dropCommand(item, current.target, folders);
      if (command !== null && run(command) === null && current.target !== null)
        expand(current.target);
    };
    const move = (moveEvent: PointerEvent) => {
      const { clientX: x, clientY: y } = moveEvent;
      if (current === null && Math.hypot(x - start.x, y - start.y) < DRAG_THRESHOLD_PX) return;
      const place = placeAt(x, y);
      const allowed = place !== undefined && dropCommand(item, place, folders) !== null;
      current = { label, icon, x, y, target: allowed ? place : undefined };
      hoverExpand.hover(place);
      setDrag(current);
    };
    const stop = listenPointer(move, finish);
    cleanup.current = () => {
      stop();
      cleanup.current = null;
    };
  };
  return { drag, begin };
}
