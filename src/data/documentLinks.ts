import type * as Y from 'yjs';
import { documentLinks, normalizeName } from '../core';
import { LOCAL_ORIGIN } from './commands/recordPatch';

/**
 * Переписывает ссылки `[[старое]]` на `[[новое]]` в тексте документа одной транзакцией
 * (переименование документа, ADR 0014). Раздел, блок и подпись ссылки сохраняются.
 * Возвращает число изменённых ссылок.
 */
export function rewriteLinks(text: Y.Text, from: string, to: string): number {
  const source = text.toJSON();
  const wanted = normalizeName(from);
  const edits = documentLinks(source)
    .filter((link) => normalizeName(link.target) === wanted)
    .map((link) => {
      const start = link.from + (link.embed ? 3 : 2);
      const body = source.slice(start, link.to - 2);
      const cut = body.search(/[#|]/);
      return { start, end: start + (cut < 0 ? body.length : cut) };
    });
  if (edits.length === 0) return 0;
  const doc = text.doc;
  const apply = () => {
    for (const edit of [...edits].reverse()) {
      text.delete(edit.start, edit.end - edit.start);
      text.insert(edit.start, to);
    }
  };
  if (doc === null) apply();
  else doc.transact(apply, LOCAL_ORIGIN);
  return edits.length;
}
