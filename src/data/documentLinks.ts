import type * as Y from 'yjs';
import { documentLinks, normalizeName, parseProperties } from '../core';
import { LOCAL_ORIGIN } from './commands/recordPatch';

interface Edit {
  readonly start: number;
  readonly end: number;
}

/** Цели ссылок в тексте документа (вне свойств — по дереву разбора). */
function bodyEdits(source: string, wanted: string): Edit[] {
  return documentLinks(source)
    .filter((link) => normalizeName(link.target) === wanted)
    .map((link) => {
      const start = link.from + (link.embed ? 3 : 2);
      const body = source.slice(start, link.to - 2);
      const cut = body.search(/[#|]/);
      return { start, end: start + (cut < 0 ? body.length : cut) };
    });
}

/** Цели ссылок в значениях свойств: `герой: "[[Гаррет]]"` (разбор по дереву их не видит). */
function propertyEdits(source: string, wanted: string): Edit[] {
  return parseProperties(source).flatMap((property) => {
    const segment = source.slice(property.from, property.to);
    return [...segment.matchAll(/\[\[([^[\]|#\n]+)/g)].flatMap((match) => {
      const target = match[1] ?? '';
      if (normalizeName(target) !== wanted) return [];
      const start = property.from + match.index + 2;
      return [{ start, end: start + target.length }];
    });
  });
}

/**
 * Переписывает ссылки `[[старое]]` на `[[новое]]` в тексте документа одной транзакцией
 * (переименование документа, ADR 0014): в тексте и в свойствах. Раздел, блок и подпись ссылки
 * сохраняются. Возвращает число изменённых ссылок.
 */
export function rewriteLinks(text: Y.Text, from: string, to: string): number {
  const source = text.toJSON();
  const wanted = normalizeName(from);
  const edits = [...bodyEdits(source, wanted), ...propertyEdits(source, wanted)].sort(
    (a, b) => b.start - a.start,
  );
  if (edits.length === 0) return 0;
  const apply = () => {
    for (const edit of edits) {
      text.delete(edit.start, edit.end - edit.start);
      text.insert(edit.start, to);
    }
  };
  if (text.doc === null) apply();
  else text.doc.transact(apply, LOCAL_ORIGIN);
  return edits.length;
}
