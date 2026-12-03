import { useEffect, useState } from 'react';
import type { DocumentId } from '../../../core';
import type { OpenProject } from '../../../data';
import { findDocumentUsage, type DocumentPlacement } from './documentUsage';

export type UsageState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly boards: readonly DocumentPlacement[] }
  | { readonly status: 'error' };

/** Доски с карточками документа; считается при показе (открываются все доски). */
export function useDocumentUsage(project: OpenProject, documentId: DocumentId): UsageState {
  const [state, setState] = useState<UsageState>({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    findDocumentUsage(project, documentId).then(
      (boards) => {
        if (!cancelled) setState({ status: 'ready', boards });
      },
      (error: unknown) => {
        console.error('Не удалось найти доски с документом', error);
        if (!cancelled) setState({ status: 'error' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [project, documentId]);
  return state;
}
