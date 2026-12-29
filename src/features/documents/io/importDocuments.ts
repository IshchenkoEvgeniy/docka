import { importFileLinks, referencedFiles, type DocumentFolderId } from '../../../core';
import type { LibraryActions } from '../library/libraryActions';
import { createDocumentWithText } from '../links/duplicateDocument';
import type { DocumentsSession } from '../useDocuments';

/** Файл для импорта: путь от корня выбранной папки (у отдельных файлов — имя). */
export interface ImportSource {
  readonly path: string;
  readonly file: File;
}

export interface ImportReport {
  readonly documents: number;
  readonly files: number;
  /** Ссылок на файлы, которых нет среди выбранных. */
  readonly missing: number;
}

const isMarkdown = (path: string) => /\.(md|markdown)$/i.test(path);
/** Служебные папки Obsidian и скрытые файлы не импортируются. */
const isHidden = (path: string) => path.split('/').some((part) => part.startsWith('.'));
const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** Папки библиотеки по пути документа: «Мир/Города/Порт.md» → Мир › Города. */
function folderResolver(actions: LibraryActions, root: DocumentFolderId | null) {
  const known = new Map<string, DocumentFolderId | null>([['', root]]);
  const ensure = (dir: string): DocumentFolderId | null => {
    const cached = known.get(dir);
    if (cached !== undefined) return cached;
    const slash = dir.lastIndexOf('/');
    const parent = ensure(slash < 0 ? '' : dir.slice(0, slash));
    const id = actions.createFolderId(parent, dir.slice(slash + 1)) ?? parent;
    known.set(dir, id);
    return id;
  };
  return (path: string) => ensure(path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
}

/** Сохраняет в проект только файлы, на которые ссылаются документы. */
async function storeReferenced(
  texts: readonly { path: string; text: string }[],
  others: readonly ImportSource[],
  storeFile: (file: File) => Promise<string | null>,
) {
  const byPath = new Map(others.map((source) => [source.path, source.file]));
  const byName = new Map<string, File>();
  for (const source of others)
    if (!byName.has(baseName(source.path))) byName.set(baseName(source.path), source.file);
  const assets = new Map<File, string | null>();
  let missing = 0;
  const store = async (file: File | undefined) => {
    if (file === undefined) {
      missing += 1;
      return;
    }
    if (!assets.has(file)) assets.set(file, await storeFile(file));
  };
  for (const { path, text } of texts) {
    const refs = referencedFiles(text, path);
    for (const ref of refs.paths) await store(byPath.get(ref));
    for (const name of refs.names) await store(byName.get(name));
  }
  const assetOf = (path: string, named: boolean) => {
    const file = named ? byName.get(path) : byPath.get(path);
    return file === undefined ? null : (assets.get(file) ?? null);
  };
  return { assetOf, files: [...assets.values()].filter((value) => value !== null).length, missing };
}

/**
 * Импорт файлов Markdown и папки Obsidian (ТЗ, раздел 6А): документы с текстом как есть,
 * папки — папками библиотеки, картинки и вложения — в файлы проекта.
 */
export async function importDocuments(
  session: DocumentsSession,
  sources: readonly ImportSource[],
  storeFile: (file: File) => Promise<string | null>,
): Promise<ImportReport> {
  const visible = sources.filter((source) => !isHidden(source.path));
  const markdown = visible.filter((source) => isMarkdown(source.path));
  const texts = await Promise.all(
    markdown.map(async (source) => ({ path: source.path, text: await source.file.text() })),
  );
  const others = visible.filter((source) => !isMarkdown(source.path));
  const stored = await storeReferenced(texts, others, storeFile);
  const folderOf = folderResolver(session.actions, null);
  let documents = 0;
  for (const { path, text } of texts) {
    // Знаки ссылок в названии не дали бы сослаться на документ через [[…]].
    const title = baseName(path)
      .replace(/\.(md|markdown)$/i, '')
      .replace(/\s*[[\]#|]+\s*/g, ' ')
      .trim();
    const body = importFileLinks(text, path, stored.assetOf);
    if ((await createDocumentWithText(session, title, body, folderOf(path))) !== null)
      documents += 1;
  }
  return { documents, files: stored.files, missing: stored.missing };
}
