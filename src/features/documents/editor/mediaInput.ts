import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { IMAGE_TYPES } from '../../../data';
import { mediaSupport } from './mediaSupport';

/** Подпись ссылки на файл: имя без расширения, без скобок разметки. */
function caption(file: File): string {
  return file.name.replace(/\.[^.]+$/, '').replace(/[[\]]/g, '') || file.name;
}

/** Разметка файла: картинка показывается, остальное — ссылка, открывающая файл. */
export function fileMarkdown(file: File, asset: string): string {
  const image = Object.hasOwn(IMAGE_TYPES, file.type);
  return `${image ? '!' : ''}[${caption(file)}](assets/${asset})`;
}

function editable(view: EditorView): boolean {
  return !view.state.readOnly;
}

/**
 * Сохраняет файлы в assets/ и вставляет их разметку в место курсора (или броска) —
 * одной правкой после сохранения всех файлов.
 */
export async function insertFiles(
  view: EditorView,
  files: readonly File[],
  at?: number,
): Promise<void> {
  if (!editable(view)) return;
  const media = view.state.facet(mediaSupport);
  const parts: string[] = [];
  for (const file of files) {
    const asset = await media.storeFile(file);
    if (asset !== null) parts.push(fileMarkdown(file, asset));
  }
  if (parts.length === 0 || !editable(view)) return;
  const pos = Math.min(at ?? view.state.selection.main.head, view.state.doc.length);
  const insert = parts.join('\n');
  view.dispatch({
    changes: { from: pos, insert },
    selection: EditorSelection.cursor(pos + insert.length),
    userEvent: 'input.paste',
    scrollIntoView: true,
  });
}

function filesOf(list: FileList | null | undefined): File[] {
  return list === null || list === undefined ? [] : [...list];
}

/** Вставка из буфера и перетаскивание файлов в текст. */
export const mediaInput = EditorView.domEventHandlers({
  paste: (event, view) => {
    if (!editable(view)) return false;
    const files = filesOf(event.clipboardData?.files);
    if (files.length === 0) return false;
    event.preventDefault();
    void insertFiles(view, files);
    return true;
  },
  drop: (event, view) => {
    if (!editable(view)) return false;
    const files = filesOf(event.dataTransfer?.files);
    if (files.length === 0) return false;
    event.preventDefault();
    const at = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? undefined;
    void insertFiles(view, files, at);
    return true;
  },
});

/** Системный выбор файлов и вставка их в текст (кнопка над клавиатурой, меню «/»). */
export async function pickAndInsert(view: EditorView): Promise<void> {
  const files = await view.state.facet(mediaSupport).pickFiles();
  if (files.length > 0) await insertFiles(view, files);
}
