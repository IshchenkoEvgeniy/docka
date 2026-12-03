import type { BoardElement, ExportFolder, FolderFile, RichNode } from '../../../core';
import type { AssetStore } from '../../../data';
import type { MarkdownContext } from '../../../elements';
import { safeFileName } from './assetPaths';
import { boardMarkdown } from './boardMarkdown';

/** Доска для экспорта в Markdown: все элементы (со свёрнутыми ветками) и их тексты. */
export interface MarkdownBoard {
  readonly title: string;
  readonly elements: ReadonlyMap<string, BoardElement>;
  readonly richTextOf: (elementId: string) => readonly RichNode[] | null;
  readonly entity: (entityId: string, asset: MarkdownContext['asset']) => string;
  readonly board: (boardId: string) => string;
  readonly document: MarkdownContext['document'];
}

export interface MarkdownFolder {
  readonly folder: ExportFolder;
  /** Файлы, которых нет на этом устройстве (ещё не доехали через синхронизацию). */
  readonly missing: number;
}

const encoder = new TextEncoder();
/** Файл ещё читается с диска — ждать, но не вечно. */
const ASSET_TIMEOUT = 30_000;

/** Содержимое файла проекта; null — файла нет на этом устройстве. */
export function readAssetBytes(store: AssetStore, name: string): Promise<Uint8Array | null> {
  return new Promise((resolve, reject) => {
    const finish = (): void => {
      const state = store.get(name);
      if (state.status === 'loading') return;
      clearTimeout(timer);
      unsubscribe();
      if (state.status === 'missing') {
        resolve(null);
        return;
      }
      fetch(state.url)
        .then((response) => response.arrayBuffer())
        .then((buffer) => {
          resolve(new Uint8Array(buffer));
        }, reject);
    };
    const unsubscribe = store.subscribe(finish);
    const timer = setTimeout(() => {
      unsubscribe();
      reject(new Error(`Файл ${name} не прочитан вовремя`));
    }, ASSET_TIMEOUT);
    finish();
  });
}

/** Папка «Название/»: документ «Название.md» и файлы в assets/ (ТЗ, раздел 9). */
export async function buildMarkdownFolder(
  board: MarkdownBoard,
  assets: AssetStore | null,
): Promise<MarkdownFolder> {
  const { markdown, assets: used } = boardMarkdown(board);
  const name = safeFileName(board.title, 'Doska');
  const files: FolderFile[] = [{ path: `${name}.md`, bytes: encoder.encode(markdown) }];
  let missing = 0;
  for (const { asset, path } of used) {
    const bytes = assets === null ? null : await readAssetBytes(assets, asset);
    if (bytes === null) missing++;
    else files.push({ path, bytes });
  }
  return { folder: { name, files }, missing };
}
