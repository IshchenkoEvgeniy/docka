import { assetMime, type AssetStore } from '../../data';
import { t } from '../../i18n';
import { readAssetBytes } from '../export';
import { appClipboard, serializePayload, type ClipboardPayload } from './clipboard';
import type { BoardModel } from './model';

/** Имена файлов проекта внутри data любых типов: имя-хэш ни с чем не спутать (ADR 0005). */
const ASSET_NAMES = /[0-9a-f]{64}\.[a-z0-9]{1,5}/g;

export function assetNamesIn(payload: ClipboardPayload): string[] {
  return [...new Set(serializePayload(payload).match(ASSET_NAMES) ?? [])];
}

/** Файлы читаются сразу: после перехода в другой проект их уже не достать. */
export function readCopiedAssets(
  assets: AssetStore | null,
  payload: ClipboardPayload,
): ReadonlyMap<string, Promise<Uint8Array | null>> {
  if (assets === null) return new Map();
  return new Map(
    assetNamesIn(payload).map((name) => [
      name,
      readAssetBytes(assets, name).catch((error: unknown) => {
        console.error('Файл скопированной карточки не прочитан', name, error);
        return null;
      }),
    ]),
  );
}

/** Докладывает в проект файлы вставленных карточек, которых в нём нет (копия из другого проекта). */
export async function restoreAssets(model: BoardModel, payload: ClipboardPayload): Promise<void> {
  const store = model.host.assets;
  if (store === null) return;
  const needed = new Set(assetNamesIn(payload));
  for (const [name, reading] of appClipboard.getState().assets) {
    if (!needed.has(name)) continue;
    if (store.get(name).status === 'ready') continue;
    try {
      const bytes = await reading;
      if (bytes === null) continue;
      // Имя — хэш содержимого: в новом проекте файл получит то же имя.
      const stored = await store.put(bytes, assetMime(name), name);
      if (!stored.ok) model.showNotice(t('board.notice.assetNotCopied', { error: stored.error }));
    } catch (error: unknown) {
      console.error('Файл не перенесён в проект', name, error);
      model.showNotice(t('board.notice.assetNotCopied', { error: String(error) }));
    }
  }
}
