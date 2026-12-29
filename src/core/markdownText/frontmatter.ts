/**
 * Свойства документа — блок frontmatter в начале текста (ТЗ, раздел 6А; ADR 0014):
 *
 *   ---
 *   статус: черновик
 *   теги: [сюжет, акт-1]
 *   ---
 *
 * Разбор — подмножество YAML без библиотеки: строка, число, да/нет, дата, список, ссылка.
 * Непонятные строки не теряются: правка свойства меняет только его строки.
 */

export interface FrontmatterRange {
  /** Конец закрывающей строки `---` (без перевода строки после неё). */
  readonly to: number;
  /** Начало текста документа после блока. */
  readonly bodyFrom: number;
}

export type PropertyValue =
  | { readonly kind: 'text'; readonly value: string }
  | { readonly kind: 'number'; readonly value: number }
  | { readonly kind: 'boolean'; readonly value: boolean }
  | { readonly kind: 'date'; readonly value: string }
  | { readonly kind: 'list'; readonly value: readonly string[] }
  | { readonly kind: 'link'; readonly value: string };

export type PropertyKind = PropertyValue['kind'];

export interface DocumentProperty {
  readonly key: string;
  readonly value: PropertyValue;
  /** Строки свойства в тексте: от начала строки ключа до конца последней строки значения. */
  readonly from: number;
  readonly to: number;
}

const FENCE = /^---\s*$/;
const CLOSE = /^(---|\.\.\.)\s*$/;

export function isFrontmatterOpening(line: string): boolean {
  return FENCE.test(line);
}

/** Границы блока свойств или null, если документ начинается не с него. */
export function frontmatterRange(text: string): FrontmatterRange | null {
  const firstEnd = text.indexOf('\n');
  if (firstEnd < 0 || !isFrontmatterOpening(text.slice(0, firstEnd))) return null;
  let start = firstEnd + 1;
  while (start <= text.length) {
    const end = text.indexOf('\n', start);
    const lineEnd = end < 0 ? text.length : end;
    if (CLOSE.test(text.slice(start, lineEnd)))
      return { to: lineEnd, bodyFrom: end < 0 ? text.length : end + 1 };
    if (end < 0) return null;
    start = end + 1;
  }
  return null;
}

/** Начало текста после блока свойств (0 — блока нет). */
export function bodyStart(text: string): number {
  return frontmatterRange(text)?.bodyFrom ?? 0;
}

/**
 * Текст с блоком свойств, заменённым пробелами (переводы строк и позиции сохраняются):
 * разборщик Markdown иначе принял бы `ключ: значение` перед `---` за заголовок.
 */
export function maskFrontmatter(text: string): string {
  const range = frontmatterRange(text);
  if (range === null) return text;
  return text.slice(0, range.to).replace(/[^\n]/g, ' ') + text.slice(range.to);
}

/** Значение без кавычек; экранирование внутри них раскрывается так же, как пишет scalarText. */
const unquote = (raw: string): string => {
  const value = raw.trim();
  if (value.length < 2) return value;
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
  if (!value.startsWith('"') || !value.endsWith('"')) return value;
  try {
    return String(JSON.parse(value));
  } catch {
    return value.slice(1, -1);
  }
};

/** Элементы списка `[a, "b, c"]`: запятая внутри кавычек список не делит, апостроф в слове — не кавычка. */
const listItems = (inner: string): string[] =>
  (inner.match(/\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*')\s*(?=,|$)|[^,]+/g) ?? [])
    .map(unquote)
    .filter((item) => item !== '');

const LINK = /^\[\[([^[\]]+)\]\]$/;
const NUMBER = /^-?\d+(\.\d+)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Значение одной строкой (`[a, b]`, число, дата, ссылка, текст). */
export function parseScalar(raw: string): PropertyValue {
  const trimmed = raw.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']') && !LINK.test(trimmed)) {
    return { kind: 'list', value: listItems(trimmed.slice(1, -1)) };
  }
  const value = unquote(trimmed);
  const link = LINK.exec(value);
  if (link?.[1] !== undefined) return { kind: 'link', value: link[1].trim() };
  if (value === trimmed && (value === 'true' || value === 'false'))
    return { kind: 'boolean', value: value === 'true' };
  if (value === trimmed && NUMBER.test(value)) return { kind: 'number', value: Number(value) };
  if (DATE.test(value)) return { kind: 'date', value };
  return { kind: 'text', value };
}

const KEY_LINE = /^([^\s#:][^:]*?):(?:\s+(.*))?\s*$/;
const ITEM_LINE = /^\s+-\s*(.*)$/;

/** Свойства по порядку; строки, которые не удалось понять, пропускаются, но остаются в тексте. */
export function parseProperties(text: string): DocumentProperty[] {
  const range = frontmatterRange(text);
  if (range === null) return [];
  const lines: { text: string; from: number; to: number }[] = [];
  let start = text.indexOf('\n') + 1;
  while (start < range.to) {
    const end = text.indexOf('\n', start);
    const lineEnd = end < 0 || end > range.to ? range.to : end;
    lines.push({ text: text.slice(start, lineEnd), from: start, to: lineEnd });
    start = lineEnd + 1;
  }
  lines.pop();
  const properties: DocumentProperty[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = line === undefined ? null : KEY_LINE.exec(line.text);
    if (line === undefined || match === null) continue;
    const key = (match[1] ?? '').trim();
    const rest = match[2] ?? '';
    if (rest.trim() !== '') {
      properties.push({ key, value: parseScalar(rest), from: line.from, to: line.to });
      continue;
    }
    const items: string[] = [];
    let to = line.to;
    while (index + 1 < lines.length) {
      const next = lines[index + 1];
      const item = next === undefined ? null : ITEM_LINE.exec(next.text);
      if (next === undefined || item === null) break;
      items.push(unquote(item[1] ?? ''));
      to = next.to;
      index += 1;
    }
    properties.push({
      key,
      value: items.length > 0 ? { kind: 'list', value: items } : { kind: 'text', value: '' },
      from: line.from,
      to,
    });
  }
  return properties;
}

const NEEDS_QUOTES = /^[\s[\]{}#&*!|>'"%@`,-]|:\s|\s#|^\s*$|^(true|false|-?\d+(\.\d+)?)$/;

function scalarText(value: string): string {
  return NEEDS_QUOTES.test(value) ? JSON.stringify(value) : value;
}

/** Строки свойства в YAML. */
export function propertyLines(key: string, value: PropertyValue): string {
  switch (value.kind) {
    case 'list':
      return value.value.length === 0
        ? `${key}: []`
        : `${key}:\n${value.value.map((item) => `  - ${scalarText(item)}`).join('\n')}`;
    case 'link':
      return `${key}: "[[${value.value}]]"`;
    case 'boolean':
    case 'number':
      return `${key}: ${String(value.value)}`;
    case 'date':
      return `${key}: ${value.value}`;
    case 'text':
      return `${key}: ${scalarText(value.value)}`;
  }
}

export interface TextChange {
  readonly from: number;
  readonly to: number;
  readonly insert: string;
}

/** Правка текста: новое значение свойства, новое свойство или удаление (value = null). */
export function propertyChange(
  text: string,
  key: string,
  value: PropertyValue | null,
): TextChange | null {
  const existing = parseProperties(text).find((property) => property.key === key);
  if (existing !== undefined) {
    if (value !== null)
      return { from: existing.from, to: existing.to, insert: propertyLines(key, value) };
    const next = text.charAt(existing.to) === '\n' ? existing.to + 1 : existing.to;
    return { from: existing.from, to: next, insert: '' };
  }
  if (value === null) return null;
  const range = frontmatterRange(text);
  if (range === null) return { from: 0, to: 0, insert: `---\n${propertyLines(key, value)}\n---\n` };
  const closingStart = text.lastIndexOf('\n', range.to - 1) + 1;
  return { from: closingStart, to: closingStart, insert: `${propertyLines(key, value)}\n` };
}
