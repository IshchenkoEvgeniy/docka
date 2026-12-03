import { useEffect, useMemo, useState } from 'react';
import type * as Y from 'yjs';
import type { CommandEnvironment } from '../../core';
import { createLibraryActions, type LibraryActions } from './library/libraryActions';
import { useDocumentLibrary, type DocumentLibraryData } from './library/useDocumentLibrary';

const NOTICE_MS = 4000;

/** Документы открытого проекта: библиотека, команды и сообщение об ошибке. */
export interface DocumentsSession {
  readonly library: DocumentLibraryData;
  readonly actions: LibraryActions;
  readonly notice: string | null;
}

export function useDocuments(projectDoc: Y.Doc, environment: CommandEnvironment): DocumentsSession {
  const library = useDocumentLibrary(projectDoc);
  const [notice, setNotice] = useState<string | null>(null);
  const actions = useMemo(
    () => createLibraryActions(projectDoc, environment, setNotice),
    [projectDoc, environment],
  );
  useEffect(() => {
    if (notice === null) return undefined;
    const timer = setTimeout(() => {
      setNotice(null);
    }, NOTICE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [notice]);
  return { library, actions, notice };
}
