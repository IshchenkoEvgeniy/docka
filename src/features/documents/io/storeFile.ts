import type { AssetStore } from '../../../data';
import { t } from '../../../i18n';

/** Файл — в assets/ проекта; ошибка — в журнал и сообщением, результат — имя файла или null. */
export async function storeProjectFile(
  assets: AssetStore | null,
  file: File,
  notify: (message: string) => void,
): Promise<string | null> {
  if (assets === null) {
    notify(t('documents.media.unavailable'));
    return null;
  }
  const stored = await assets.put(new Uint8Array(await file.arrayBuffer()), file.type, file.name);
  if (stored.ok) return stored.value;
  console.error('Файл документа не сохранён', file.name, stored.error);
  notify(t('documents.media.failed', { error: stored.error }));
  return null;
}
