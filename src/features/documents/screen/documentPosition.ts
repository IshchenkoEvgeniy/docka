import { EditorSelection } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { useLayoutEffect, useRef } from 'react';
import * as Y from 'yjs';
import type { DocumentId } from '../../../core';

interface DocumentPosition {
  readonly anchor: Y.RelativePosition;
  readonly head: Y.RelativePosition;
  readonly top: number;
}

export type DocumentPositions = Map<DocumentId, DocumentPosition>;

/** Координаты Yjs переживают вставки перед курсором, пока пользователь работает в другой вкладке. */
export function useDocumentPosition(
  positions: DocumentPositions,
  id: DocumentId,
  view: EditorView | null,
  text: Y.Text,
  anchorPending: boolean,
) {
  const scroller = useRef<HTMLDivElement>(null);
  const jump = useRef(anchorPending);
  jump.current = anchorPending;
  useLayoutEffect(() => {
    const container = scroller.current;
    const doc = text.doc;
    if (view === null || container === null || doc === null) return undefined;
    const saved = positions.get(id);
    let top = container.scrollTop;
    const moved = () => {
      top = container.scrollTop;
    };
    container.addEventListener('scroll', moved, { passive: true });
    let frame = 0;
    if (saved !== undefined && !jump.current) {
      const anchor = Y.createAbsolutePositionFromRelativePosition(saved.anchor, doc);
      const head = Y.createAbsolutePositionFromRelativePosition(saved.head, doc);
      if (anchor?.type === text && head?.type === text) {
        view.dispatch({ selection: EditorSelection.range(anchor.index, head.index) });
      }
      top = saved.top;
      frame = requestAnimationFrame(() => {
        container.scrollTop = saved.top;
      });
    }
    return () => {
      cancelAnimationFrame(frame);
      container.removeEventListener('scroll', moved);
      const selection = view.state.selection.main;
      positions.set(id, {
        anchor: Y.createRelativePositionFromTypeIndex(text, selection.anchor),
        head: Y.createRelativePositionFromTypeIndex(text, selection.head),
        top: container.isConnected ? container.scrollTop : top,
      });
    };
  }, [positions, id, view, text]);
  return scroller;
}
