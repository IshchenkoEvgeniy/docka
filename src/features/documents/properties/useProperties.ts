import type { EditorView } from '@codemirror/view';
import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import {
  parseProperties,
  propertyChange,
  type DocumentProperty,
  type PropertyValue,
} from '../../../core';

const DELAY_MS = 150;

/** Свойства документа и их правка через редактор (одна правка — один шаг отмены). */
export function useProperties(text: Y.Text, view: EditorView | null) {
  const [properties, setProperties] = useState<readonly DocumentProperty[]>(() =>
    parseProperties(text.toJSON()),
  );
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const update = () => {
      setProperties(parseProperties(text.toJSON()));
    };
    const schedule = () => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(update, DELAY_MS);
    };
    update();
    text.observe(schedule);
    return () => {
      text.unobserve(schedule);
      if (timer !== null) clearTimeout(timer);
    };
  }, [text]);
  const set = (key: string, value: PropertyValue | null): void => {
    if (view === null) return;
    const change = propertyChange(view.state.doc.toString(), key, value);
    if (change === null) return;
    view.dispatch({ changes: change, userEvent: 'input.properties' });
    setProperties(parseProperties(view.state.doc.toString()));
  };
  return { properties, set };
}
