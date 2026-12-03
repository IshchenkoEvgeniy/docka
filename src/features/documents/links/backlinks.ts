import {
  resolveLink,
  type DocumentFacts,
  type LinkCandidate,
  type LinkTargetKind,
  type MarkdownDocument,
} from '../../../core';

/** Документ, который ссылается на цель, и строки со ссылками. */
export interface Backlink {
  readonly document: MarkdownDocument;
  readonly lines: readonly string[];
}

export interface BacklinkTarget {
  readonly kind: LinkTargetKind;
  readonly id: string;
}

/**
 * Кто ссылается на документ, сущность или доску (ADR 0014). Ссылка считается по той цели,
 * на которую она реально ведёт: неоднозначная — только на первую по порядку.
 * Документ, ссылающийся на себя, в список не попадает.
 */
export function findBacklinks(
  target: BacklinkTarget,
  facts: ReadonlyMap<string, DocumentFacts>,
  documents: readonly MarkdownDocument[],
  candidates: readonly LinkCandidate[],
): Backlink[] {
  const pointsHere = (name: string) => {
    if (name.trim() === '') return false;
    const resolution = resolveLink(name, candidates);
    return (
      resolution.status !== 'missing' &&
      resolution.candidate.kind === target.kind &&
      resolution.candidate.id === target.id
    );
  };
  return documents
    .filter((document) => !(target.kind === 'document' && document.id === target.id))
    .flatMap((document) => {
      const links = facts.get(document.id)?.links.filter((link) => pointsHere(link.target)) ?? [];
      if (links.length === 0) return [];
      return [{ document, lines: [...new Set(links.map((link) => link.line))] }];
    })
    .sort((a, b) => a.document.title.localeCompare(b.document.title));
}
