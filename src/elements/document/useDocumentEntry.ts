import { useCallback, useSyncExternalStore } from 'react';
import { useElementRuntime, type DocumentEntry } from '../runtime';

const noSubscribe = () => () => undefined;

/** Документ для карточки; null — документа нет (удалён окончательно или ещё не доехал). */
export function useDocumentEntry(documentId: string): DocumentEntry | null {
  const { documents } = useElementRuntime();
  const get = useCallback(() => documents?.get(documentId) ?? null, [documents, documentId]);
  return useSyncExternalStore(documents?.subscribe ?? noSubscribe, get);
}
