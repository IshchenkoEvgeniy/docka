import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import type { DocumentFolder, MarkdownDocument } from '../../../core';
import { readDocumentFolders, readDocuments } from '../../../data';

export interface DocumentLibraryData {
  /** Все папки и документы, в том числе в корзине. */
  readonly folders: readonly DocumentFolder[];
  readonly documents: readonly MarkdownDocument[];
}

function read(projectDoc: Y.Doc): DocumentLibraryData {
  return {
    folders: readDocumentFolders(projectDoc).items,
    documents: readDocuments(projectDoc).items,
  };
}

/** Библиотека документов проекта; перечитывается при правке документа проекта. */
export function useDocumentLibrary(projectDoc: Y.Doc): DocumentLibraryData {
  const [data, setData] = useState(() => read(projectDoc));
  useEffect(() => {
    const update = (): void => {
      setData(read(projectDoc));
    };
    update();
    projectDoc.on('update', update);
    return () => {
      projectDoc.off('update', update);
    };
  }, [projectDoc]);
  return data;
}
