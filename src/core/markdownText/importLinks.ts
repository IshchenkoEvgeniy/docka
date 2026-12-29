/**
 * Импорт Markdown и папки Obsidian (ТЗ, раздел 6А; ADR 0014): ссылки на файлы рядом с
 * документом переводятся на файлы проекта `assets/<sha256>.<ext>`. Ссылки `[[Документ]]`
 * остаются как есть — по названиям они найдут импортированные документы.
 */

const FILE_EMBED = /!\[\[([^[\]|#\n]+\.[A-Za-z0-9]{1,5})(\|[^[\]\n]*)?\]\]/g;
/** Адрес — в `<…>` (с пробелами) или как есть (со скобками внутри); за ним может быть подпись. */
const MARKDOWN_LINK =
  /(!?)\[([^\]\n]*)\]\(\s*(?:<([^<>\n]+)>|((?:[^()\s]|\([^()\s]*\))+))(?:\s+"[^"\n]*")?\s*\)/g;
const EXTERNAL = /^([a-z][a-z0-9+.-]*:|#|assets\/[0-9a-f]{64}\.)/i;

/** Путь файла, на который ссылается документ, относительно корня импорта. */
export function resolveImportPath(documentPath: string, target: string): string {
  const decoded = (() => {
    try {
      return decodeURIComponent(target);
    } catch {
      return target;
    }
  })();
  const base = documentPath.split('/').slice(0, -1);
  const parts = decoded.startsWith('/') ? [] : [...base];
  for (const part of decoded.replace(/^\//, '').split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/');
}

const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/**
 * Ссылки на файлы документа; `asset` возвращает имя файла проекта для пути (или имени — у
 * `![[файл]]` Obsidian ищет по всему хранилищу) либо null, если файла в импорте нет.
 */
export function importFileLinks(
  text: string,
  documentPath: string,
  asset: (path: string, byName: boolean) => string | null,
): string {
  const embedded = text.replace(FILE_EMBED, (whole, name: string) => {
    const found = asset(name.trim(), true);
    return found === null ? whole : `![${fileName(name.trim())}](assets/${found})`;
  });
  return embedded.replace(MARKDOWN_LINK, (whole, bang: string, label: string, ...rest) => {
    const [spaced, plain] = rest as (string | undefined)[]; // группы адреса: одна из двух
    const target = spaced ?? plain ?? '';
    if (EXTERNAL.test(target) || target.toLowerCase().endsWith('.md')) return whole;
    const found = asset(resolveImportPath(documentPath, target), false);
    return found === null ? whole : `${bang}[${label}](assets/${found})`;
  });
}

/** Пути файлов, на которые ссылается документ: чтобы сохранить в проект только нужные. */
export function referencedFiles(
  text: string,
  documentPath: string,
): { paths: string[]; names: string[] } {
  const paths: string[] = [];
  const names: string[] = [];
  importFileLinks(text, documentPath, (path, byName) => {
    (byName ? names : paths).push(path);
    return null;
  });
  return { paths, names };
}
