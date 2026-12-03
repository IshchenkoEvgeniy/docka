import { useMemo } from 'react';
import type { Board, LinkCandidate } from '../../../core';
import { useEntities, useEntityTypes } from '../../../elements';
import type { DocumentLibraryData } from '../library/useDocumentLibrary';
import { buildLinkCandidates } from './linkCandidates';

/** Цели ссылок проекта; пересчитываются при изменении документов, досок и сущностей. */
export function useLinkCandidates(
  library: DocumentLibraryData,
  boards: readonly Board[],
): readonly LinkCandidate[] {
  const entities = useEntities();
  const types = useEntityTypes();
  const { documents, folders } = library;
  return useMemo(
    () => buildLinkCandidates({ documents, folders, boards, entities, types }),
    [documents, folders, boards, entities, types],
  );
}
