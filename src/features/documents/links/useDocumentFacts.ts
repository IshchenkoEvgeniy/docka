import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { folderLookup, isDocumentInTrash } from '../../../core';
import type { DocumentLibraryData } from '../library/useDocumentLibrary';
import type { DocumentIndex, DocumentIndexSnapshot } from './documentIndex';

/**
 * Ссылки и теги всех документов. Индекс перечитывается, когда он нужен (`active`) и когда
 * меняется состав документов, а не при каждой правке документа проекта; правки текста
 * других документов видны при следующем открытии панели.
 */
export function useDocumentFacts(
  index: DocumentIndex,
  library: DocumentLibraryData,
  active: boolean,
): DocumentIndexSnapshot {
  const snapshot = useSyncExternalStore(index.subscribe, index.getSnapshot);
  const live = useMemo(() => {
    const lookup = folderLookup(library.folders);
    return library.documents.filter((document) => !isDocumentInTrash(document, lookup));
  }, [library]);
  const latest = useRef(live);
  latest.current = live;
  const key = live.map((document) => `${document.id}:${String(document.updatedAt)}`).join('|');
  useEffect(() => {
    if (active) void index.refresh(latest.current);
  }, [active, key, index]);
  return snapshot;
}
