import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import { bodyStart, countWords } from '../../../core';

export interface TextStats {
  readonly words: number;
  readonly characters: number;
}

/** Пересчёт не на каждую букву: счёт слов читает весь текст. */
const RECOUNT_DELAY_MS = 400;

/** Слова и символы текста без блока свойств (как строка состояния Obsidian). */
export function textStats(markdown: string): TextStats {
  const body = markdown.slice(bodyStart(markdown));
  return { words: countWords(body), characters: body.replace(/\s/g, '').length };
}

/** Счётчики текста документа; обновляются после паузы в наборе. */
export function useTextStats(text: Y.Text): TextStats {
  const [stats, setStats] = useState(() => textStats(text.toJSON()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const recount = () => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        setStats(textStats(text.toJSON()));
      }, RECOUNT_DELAY_MS);
    };
    setStats(textStats(text.toJSON()));
    text.observe(recount);
    return () => {
      text.unobserve(recount);
      if (timer !== null) clearTimeout(timer);
    };
  }, [text]);
  return stats;
}
