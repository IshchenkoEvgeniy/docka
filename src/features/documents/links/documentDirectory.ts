import { DocumentIdSchema, documentExcerpt, folderLookup, isDocumentInTrash } from '../../../core';
import { documentTextOf, type OpenProject } from '../../../data';
import type { DocumentDirectory, DocumentEntry } from '../../../elements';
import type { DocumentLibraryData } from '../library/useDocumentLibrary';

const EXCERPT_DELAY_MS = 300;

export interface ProjectDocumentDirectory extends DocumentDirectory {
  /** Новые записи библиотеки (название, корзина). */
  readonly setLibrary: (library: DocumentLibraryData) => void;
  readonly dispose: () => void;
}

const sameEntry = (a: DocumentEntry, b: DocumentEntry) =>
  a.title === b.title && a.excerpt === b.excerpt && a.deleted === b.deleted;

/** Читает текст документа и сообщает начало текста сейчас и после каждой правки (с паузой). */
async function watchExcerpt(
  project: OpenProject,
  id: string,
  onExcerpt: (excerpt: string) => void,
): Promise<(() => void) | null> {
  const parsed = DocumentIdSchema.safeParse(id);
  if (!parsed.success) return null;
  const stored = await project.openText(parsed.data);
  const text = documentTextOf(stored.doc);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const update = () => {
    onExcerpt(documentExcerpt(text.toJSON()));
  };
  const schedule = () => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(update, EXCERPT_DELAY_MS);
  };
  update();
  stored.doc.on('update', schedule);
  return () => {
    stored.doc.off('update', schedule);
    if (timer !== null) clearTimeout(timer);
  };
}

function createListeners() {
  const set = new Set<() => void>();
  return {
    subscribe: (listener: () => void) => {
      set.add(listener);
      return () => set.delete(listener);
    },
    notify: () => {
      set.forEach((listener) => {
        listener();
      });
    },
    clear: () => {
      set.clear();
    },
  };
}

/** Запись каталога по записи библиотеки; null — документа нет. */
function buildEntry(
  library: DocumentLibraryData,
  id: string,
  excerpt: string | null,
): DocumentEntry | null {
  const record = library.documents.find((document) => document.id === id);
  if (record === undefined) return null;
  return {
    title: record.title,
    excerpt,
    deleted: isDocumentInTrash(record, folderLookup(library.folders)),
  };
}

/**
 * Документы для карточек на досках (ADR 0014): название из записи, начало текста — из
 * текста документа. Текст читается при первом показе карточки и остаётся открытым:
 * правка документа сразу видна на карточке. Записи не меняются без изменений — так
 * карточки не перерисовываются зря.
 */
export function createDocumentDirectory(project: OpenProject): ProjectDocumentDirectory {
  let library: DocumentLibraryData = { documents: [], folders: [] };
  const entries = new Map<string, DocumentEntry>();
  const excerpts = new Map<string, string>();
  const loading = new Set<string>();
  const listeners = createListeners();
  const notify = listeners.notify;
  const stops: (() => void)[] = [];
  const load = (id: string) => {
    if (loading.has(id)) return;
    loading.add(id);
    watchExcerpt(project, id, (excerpt) => {
      excerpts.set(id, excerpt);
      notify();
    }).then(
      (stop) => {
        if (stop !== null) stops.push(stop);
      },
      (error: unknown) => {
        console.error('Документ для карточки не прочитан', id, error);
      },
    );
  };
  const entryFor = (id: string): DocumentEntry | null => {
    const next = buildEntry(library, id, excerpts.get(id) ?? null);
    const previous = entries.get(id);
    if (next === null || (previous !== undefined && sameEntry(previous, next)))
      return next === null ? null : (previous ?? next);
    entries.set(id, next);
    return next;
  };
  return {
    subscribe: listeners.subscribe,
    get: (id) => {
      const entry = entryFor(id);
      if (entry !== null && !excerpts.has(id)) load(id);
      return entry;
    },
    setLibrary: (next) => {
      library = next;
      notify();
    },
    dispose: () => {
      stops.forEach((stop) => {
        stop();
      });
      listeners.clear();
    },
  };
}
