import type { FileSaver, FolderFile, FolderSaver, MarkdownDocument } from '../../../core';
import { documentTextOf, type AssetStore } from '../../../data';
import { readAssetBytes, safeFileName } from '../../export';
import { documentLabel } from '../library/libraryMenus';
import type { DocumentsSession } from '../useDocuments';
import type { ImportSource } from './importDocuments';

/** Что импорту и экспорту документов нужно от платформы и проекта. */
export interface DocumentIo {
  readonly assets: AssetStore | null;
  readonly saveFile: FileSaver;
  /** Папкой (документ и его файлы); null — нельзя (браузер). */
  readonly saveFolder: FolderSaver | null;
  readonly storeFile: (file: File) => Promise<string | null>;
}

const encoder = new TextEncoder();
const ASSET = /assets\/([0-9a-f]{64}\.[a-z0-9]{1,5})/g;

/**
 * Документ в .md: папкой вместе с его файлами из assets/ (ссылки остаются рабочими), а где
 * папку записать нельзя — одним файлом.
 */
export async function exportDocument(
  session: DocumentsSession,
  document: MarkdownDocument,
  io: DocumentIo,
): Promise<boolean> {
  const stored = await session.project.openText(document.id);
  const text = documentTextOf(stored.doc).toJSON();
  const name = safeFileName(documentLabel(document), 'document');
  const bytes = encoder.encode(text);
  if (io.saveFolder === null || io.assets === null)
    return io.saveFile({ name: `${name}.md`, mime: 'text/markdown', bytes });
  const files: FolderFile[] = [{ path: `${name}.md`, bytes }];
  for (const asset of new Set([...text.matchAll(ASSET)].flatMap((match) => match[1] ?? []))) {
    const data = await readAssetBytes(io.assets, asset);
    if (data !== null) files.push({ path: `assets/${asset}`, bytes: data });
  }
  return io.saveFolder({ name, files });
}

/** Системный выбор файлов Markdown или целой папки (хранилище Obsidian). */
export function pickImportSources(folder: boolean): Promise<ImportSource[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    if (folder) input.setAttribute('webkitdirectory', '');
    else input.accept = '.md,.markdown,text/markdown,image/*,application/pdf';
    input.addEventListener('change', () => {
      const files = input.files === null ? [] : [...input.files];
      resolve(files.map((file) => ({ path: file.webkitRelativePath || file.name, file })));
    });
    input.addEventListener('cancel', () => {
      resolve([]);
    });
    input.click();
  });
}
