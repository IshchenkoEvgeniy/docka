import { escapeMarkdown, markdownPath, richTextToPlain, type RichNode } from '../core';

/** Текст одной строкой: для заголовков разделов и подписей. */
export function singleLine(rich: readonly RichNode[] | null): string {
  return rich === null
    ? ''
    : richTextToPlain(rich)
        .replace(/\s*\n\s*/g, ' ')
        .trim();
}

/** Заголовок раздела (колонка, рамка, заголовок на доске): одна строка уровня «##». */
export function headingMarkdown(rich: readonly RichNode[] | null): string {
  const title = singleLine(rich);
  return title === '' ? '' : `## ${escapeMarkdown(title)}`;
}

/** Раздел: заголовок и содержимое (вложенные элементы колонки). */
export function sectionMarkdown(rich: readonly RichNode[] | null, body: string): string {
  return [headingMarkdown(rich), body].filter((part) => part.trim() !== '').join('\n\n');
}

/** Ссылка на файл проекта, скопированный в папку экспорта; image — показать картинкой. */
export function fileLinkMarkdown(name: string, path: string, image = false): string {
  // Карточка без файла (ещё не загружен): только имя, без пустой ссылки.
  if (path === '') return escapeMarkdown(name);
  return `${image ? '!' : ''}[${escapeMarkdown(name)}](${markdownPath(path)})`;
}
