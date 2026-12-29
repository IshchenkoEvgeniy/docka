import type { Point } from '../../canvas';
import { parseOutline, type SystemClipboard } from '../../core';
import { t } from '../../i18n';
import { createFromText, createNote, pastePayload, stopEditing } from './boardActions';
import { insertFiles } from './files';
import { appClipboard, parsePayload, type ClipboardContent } from './clipboard';
import { isSamePicture } from './pictures';
import { createMindMapFromOutline } from './mindMapActions';
import type { BoardModel } from './model';

/** Windows хранит переводы строк как CRLF: своя копия должна узнаваться и после этого. */
const sameText = (a: string, b: string) =>
  a.replaceAll('\r\n', '\n') === b.replaceAll('\r\n', '\n');

/** Что вставить из системного буфера: свой формат, наш же текст (система потеряла формат) или чужой текст. */
export function resolvePaste(
  json: string,
  text: string,
  remembered: ClipboardContent | null,
):
  | { kind: 'elements'; content: ClipboardContent['payload'] }
  | { kind: 'text'; text: string }
  | null {
  const payload = parsePayload(json);
  if (payload !== null) return { kind: 'elements', content: payload };
  if (remembered !== null && text !== '' && sameText(text, remembered.plainText))
    return { kind: 'elements', content: remembered.payload };
  if (text.trim() !== '') return { kind: 'text', text };
  return null;
}

export function applyPaste(
  model: BoardModel,
  resolved: ReturnType<typeof resolvePaste>,
  at: Point,
): void {
  if (resolved === null) model.showNotice(t('board.notice.nothingToPaste'));
  else if (resolved.kind === 'elements') pastePayload(model, resolved.content, at);
  else pasteText(model, resolved.text, at);
}

/**
 * Вложенный список с маркерами — майнд-картой; ссылка — карточкой ссылки, текст из Excel —
 * таблицей, остальное — заметкой.
 */
function pasteText(model: BoardModel, text: string, at: Point): void {
  const outline = parseOutline(text);
  if (outline !== null) createMindMapFromOutline(model, outline, at);
  else if (!createFromText(model, text, at)) createNote(model, at, text);
}

/** «Вставить как майнд-карту»: каждая строка текста из буфера — пункт карты. */
export async function pasteAsMindMap(model: BoardModel, at: Point): Promise<void> {
  let text = '';
  try {
    text = model.host.readClipboard === null ? '' : (await model.host.readClipboard()).text;
  } catch (error: unknown) {
    console.error('Буфер обмена не прочитан', error);
  }
  const outline = parseOutline(text, true);
  if (outline === null) model.showNotice(t('mindMap.nothingToPaste'));
  else createMindMapFromOutline(model, outline, at);
}

/** Файлы из буфера: своя скопированная картинка вставляется копией карточки, чужие — файлами. */
export async function pasteFiles(
  model: BoardModel,
  files: readonly File[],
  at: Point,
  insert: () => Promise<void>,
): Promise<void> {
  const { content, picture } = appClipboard.getState();
  const [only] = files;
  const own =
    content !== null &&
    picture !== null &&
    only !== undefined &&
    files.length === 1 &&
    (await isSamePicture(picture, only));
  if (own) pastePayload(model, content.payload, at);
  else await insert();
}

type Remembered = ReturnType<typeof appClipboard.getState>;

/** В системном буфере нет ничего новее копии из приложения. */
function isRememberedFresh(remembered: Remembered, system: SystemClipboard): boolean {
  if (system.changedAt !== undefined && system.changedAt <= remembered.copiedAt) return true;
  if (system.files.length > 0) return false;
  // Копия без текста (фигура, рисунок) оставляет в системе пустую строку.
  if (remembered.written) return system.text === '' && remembered.content?.plainText === '';
  return system.changedAt === undefined;
}

/**
 * Кнопка и меню работают без события paste, в том числе с Android content:// изображениями.
 */
export async function pasteFromApp(model: BoardModel, at: Point): Promise<void> {
  const state = appClipboard.getState();
  const remembered = state.content;
  let content: SystemClipboard;
  try {
    if (model.host.readClipboard === null) throw new Error('Clipboard unavailable');
    content = await model.host.readClipboard();
  } catch (error: unknown) {
    if (remembered !== null) pastePayload(model, remembered.payload, at);
    else {
      console.error('Буфер обмена не прочитан', error);
      model.showNotice(t('board.notice.clipboardUnavailable'));
    }
    return;
  }
  try {
    if (remembered !== null && isRememberedFresh(state, content)) {
      pastePayload(model, remembered.payload, at);
      return;
    }
    if (content.files.length > 0) {
      stopEditing(model);
      const files = content.files.map(
        (file) => new File([new Uint8Array(file.bytes)], file.name, { type: file.mime }),
      );
      await pasteFiles(model, files, at, () => insertFiles(model, files, at));
    } else applyPaste(model, resolvePaste('', content.text, remembered), at);
  } catch (error: unknown) {
    console.error('Содержимое буфера не вставлено', error);
    model.showNotice(t('board.notice.pasteFailed', { error: String(error) }));
  }
}
