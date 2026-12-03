import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import { documentOutline, type OutlineHeading } from '../../../core';

const OUTLINE_DELAY_MS = 250;

/** Оглавление документа; пересчитывается после паузы в наборе, а не на каждую букву. */
export function useOutline(text: Y.Text, active: boolean): readonly OutlineHeading[] {
  const [outline, setOutline] = useState<readonly OutlineHeading[]>([]);
  useEffect(() => {
    if (!active) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const update = () => {
      setOutline(documentOutline(text.toJSON()));
    };
    const schedule = () => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(update, OUTLINE_DELAY_MS);
    };
    update();
    text.observe(schedule);
    return () => {
      text.unobserve(schedule);
      if (timer !== null) clearTimeout(timer);
    };
  }, [text, active]);
  return outline;
}
