/** Файл проекта и его путь в папке экспорта. */
export interface MarkdownAsset {
  readonly asset: string;
  readonly path: string;
}

const FOLDER = 'assets';

/** Имя файла без символов, запрещённых в Windows и Android, и без управляющих символов. */
export function safeFileName(name: string, fallback: string): string {
  const clean = name
    .replace(/\p{Cc}/gu, '_')
    .replace(/[<>:"/\\|?*#^[\]]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 100);
  return clean === '' ? fallback : clean;
}

function withExtension(name: string, asset: string): string {
  const extension = asset.slice(asset.lastIndexOf('.'));
  return name.toLowerCase().endsWith(extension) ? name : `${name}${extension}`;
}

/**
 * Читаемые имена файлов в assets/ папки экспорта: имя с доски, без совпадений.
 * Один файл проекта, показанный несколько раз, копируется один раз.
 */
export function createAssetPaths() {
  const byAsset = new Map<string, string>();
  const used = new Set<string>();
  const pathOf = (asset: string, name: string): string => {
    const known = byAsset.get(asset);
    if (known !== undefined) return known;
    const base = withExtension(safeFileName(name, asset.slice(0, 12)), asset);
    const dot = base.lastIndexOf('.');
    let candidate = base;
    for (let copy = 2; used.has(candidate.toLowerCase()); copy++)
      candidate = `${base.slice(0, dot)} (${String(copy)})${base.slice(dot)}`;
    used.add(candidate.toLowerCase());
    const path = `${FOLDER}/${candidate}`;
    byAsset.set(asset, path);
    return path;
  };
  const list = (): MarkdownAsset[] => [...byAsset].map(([asset, path]) => ({ asset, path }));
  return { pathOf, list };
}

export type AssetPaths = ReturnType<typeof createAssetPaths>;
