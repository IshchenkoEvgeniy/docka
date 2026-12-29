import { definitionFor } from '../../elements';
import { t } from '../../i18n';
import { selectedElements } from './boardActions';
import { NOTHING_COPIED, appClipboard, type ClipboardContent } from './clipboard';
import { readCopiedAssets } from './clipboardAssets';
import { copySelection } from './copySelection';
import type { BoardModel } from './model';
import { pictureToPng } from './pictures';

/** Запоминает выделенное внутри приложения; null — копировать нечего. */
export function rememberCopy(model: BoardModel): ClipboardContent | null {
  const content = copySelection(model);
  if (content === null) return null;
  appClipboard.setState({
    ...NOTHING_COPIED,
    content,
    copiedAt: Date.now(),
    assets: readCopiedAssets(model.host.assets, content.payload),
  });
  return content;
}

/** Адрес картинки, если выделена она одна и её файл прочитан. */
function selectedPictureUrl(model: BoardModel): string | null {
  const [only, ...rest] = selectedElements(model);
  if (only === undefined || rest.length > 0) return null;
  const name = definitionFor(only.type).picture(only);
  const state = name === null ? undefined : model.host.assets?.get(name);
  return state?.status === 'ready' ? state.url : null;
}

/**
 * Одна картинка кладётся в системный буфер изображением: её можно вставить в мессенджер
 * или редактор. false — выделено другое, буфер не тронут.
 */
export async function sharePicture(model: BoardModel, content: ClipboardContent): Promise<boolean> {
  const write = model.host.writeClipboard;
  const url = selectedPictureUrl(model);
  if (url === null || write === null) return false;
  try {
    const png = pictureToPng(url);
    await write({ text: content.plainText, png });
    const picture = await png;
    // Пока картинка готовилась, могли скопировать что-то ещё.
    if (appClipboard.getState().content === content)
      appClipboard.setState({ written: true, picture });
  } catch (error: unknown) {
    console.error('Картинка не записана в системный буфер', error);
    model.showNotice(t('board.notice.pictureNotCopied'));
  }
  return true;
}

/** «Копировать» из меню: события copy нет, поэтому система получает копию отдельной записью. */
export function copyToClipboards(model: BoardModel): void {
  const content = rememberCopy(model);
  if (content === null) return;
  void shareCopy(model, content);
}

async function shareCopy(model: BoardModel, content: ClipboardContent): Promise<void> {
  if ((await sharePicture(model, content)) || model.host.writeClipboard === null) return;
  try {
    await model.host.writeClipboard({ text: content.plainText, png: null });
    if (appClipboard.getState().content === content) appClipboard.setState({ written: true });
  } catch (error: unknown) {
    // Копия внутри приложения уже есть, вставка в Доску работает и без системного буфера.
    console.error('Копия не записана в системный буфер', error);
  }
}
