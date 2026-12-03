import {
  folderLookup,
  isDocumentInTrash,
  type Board,
  type DocumentFolder,
  type Entity,
  type EntityType,
  type LinkCandidate,
  type MarkdownDocument,
} from '../../../core';
import { typeName } from '../../../elements';
import { t } from '../../../i18n';

export interface CandidateSources {
  readonly documents: readonly MarkdownDocument[];
  readonly folders: readonly DocumentFolder[];
  /** Живые доски (без корзины). */
  readonly boards: readonly Board[];
  readonly entities: ReadonlyMap<string, Entity>;
  readonly types: ReadonlyMap<string, EntityType>;
}

/** Документы, сущности и доски проекта, на которые может вести `[[ссылка]]` (ADR 0014). */
export function buildLinkCandidates(sources: CandidateSources): LinkCandidate[] {
  const lookup = folderLookup(sources.folders);
  const documents = sources.documents
    .filter((document) => !isDocumentInTrash(document, lookup) && document.title.trim() !== '')
    .map((document) => ({
      kind: 'document' as const,
      id: document.id,
      name: document.title,
      aliases: Object.entries(document.aliases)
        .filter(([, active]) => active)
        .map(([alias]) => alias),
      qualifier: t('documents.links.document'),
    }));
  const entities = [...sources.entities.values()]
    .filter((entity) => entity.deletedAt === null && entity.name.trim() !== '')
    .map((entity) => {
      const type = sources.types.get(entity.typeId);
      return {
        kind: 'entity' as const,
        id: entity.id,
        name: entity.name,
        aliases: [],
        qualifier: type === undefined ? t('documents.links.entity') : typeName(type),
      };
    });
  const boards = sources.boards
    .filter((board) => board.title.trim() !== '')
    .map((board) => ({
      kind: 'board' as const,
      id: board.id,
      name: board.title,
      aliases: [],
      qualifier: t('documents.links.board'),
    }));
  return [...documents, ...entities, ...boards];
}
