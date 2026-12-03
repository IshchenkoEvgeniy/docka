import * as Y from 'yjs';
import { analyzeDocument, type DocumentFacts, type MarkdownDocument } from '../../../core';
import { documentTextOf, type OpenProject } from '../../../data';

/**
 * Индекс документов в памяти (ADR 0014, как поиск в ADR 0006): ссылки, теги и задачи каждого
 * документа. Тексты читаются при первой необходимости, дальше — только изменившиеся;
 * не открытые документы закрываются после чтения. На диск не пишется.
 */
export interface DocumentIndexSnapshot {
  /** Прошло ли хотя бы одно полное чтение. */
  readonly ready: boolean;
  readonly facts: ReadonlyMap<string, DocumentFacts>;
}

export interface DocumentIndex {
  readonly refresh: (documents: readonly MarkdownDocument[]) => Promise<void>;
  readonly getSnapshot: () => DocumentIndexSnapshot;
  readonly subscribe: (listener: () => void) => () => void;
}

const versionOf = (doc: Y.Doc) => Y.encodeStateVector(doc).join(',');

/** Свежие сведения о документе или null, если текст не менялся с прошлого чтения. */
async function readFacts(
  project: OpenProject,
  versions: Map<string, string>,
  document: MarkdownDocument,
): Promise<DocumentFacts | null> {
  const wasOpen = project.openTextIds().includes(document.id);
  const stored = await project.openText(document.id);
  const version = versionOf(stored.doc);
  const changed = versions.get(document.id) !== version;
  const facts = changed ? analyzeDocument(documentTextOf(stored.doc).toJSON()) : null;
  versions.set(document.id, version);
  if (!wasOpen) await project.closeText(document.id);
  return facts;
}

export function createDocumentIndex(project: OpenProject): DocumentIndex {
  const versions = new Map<string, string>();
  let snapshot: DocumentIndexSnapshot = { ready: false, facts: new Map() };
  const listeners = new Set<() => void>();
  let running: Promise<void> | null = null;
  const run = async (documents: readonly MarkdownDocument[]) => {
    const next = new Map<string, DocumentFacts>();
    let changed = !snapshot.ready;
    for (const document of documents) {
      try {
        const facts = await readFacts(project, versions, document);
        const known = facts ?? snapshot.facts.get(document.id);
        if (facts !== null) changed = true;
        if (known !== undefined) next.set(document.id, known);
      } catch (error: unknown) {
        console.error('Документ не прочитан для индекса ссылок', document.id, error);
      }
    }
    if (next.size !== snapshot.facts.size) changed = true;
    if (!changed) return;
    snapshot = { ready: true, facts: next };
    listeners.forEach((listener) => {
      listener();
    });
  };
  return {
    refresh: (documents) => {
      // Повторный вызов во время чтения дождётся его и прочитает ещё раз — с новыми правками.
      const next = (running ?? Promise.resolve()).then(() => run(documents));
      running = next.finally(() => {
        if (running === next) running = null;
      });
      return next;
    },
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
