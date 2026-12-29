import type * as Y from 'yjs';
import { ElementSchema } from '../core';
import { documentTextOf } from './documentText';
import { MIGRATION_ORIGIN } from './migrations';
import { readElements } from './projectDocument';
import { prepareRecordPatch } from './commands/recordPatch';

/**
 * Починка документа при открытии. Правки идемпотентны: два устройства могут сделать их
 * одновременно и получат одно и то же.
 */

/**
 * Переводы строк Windows из импортированных файлов: редактор считает `\r\n` одним символом,
 * а Y.Text — двумя, и правки записывались бы со сдвигом.
 */
export function dropCarriageReturns(doc: Y.Doc): void {
  const text = documentTextOf(doc);
  const source = text.toJSON();
  if (!source.includes('\r')) return;
  doc.transact(() => {
    for (
      let at = source.lastIndexOf('\r');
      at >= 0;
      at = at === 0 ? -1 : source.lastIndexOf('\r', at - 1)
    ) {
      text.delete(at, 1);
      if (source[at + 1] !== '\n') text.insert(at, '\n');
    }
  }, MIGRATION_ORIGIN);
}

/**
 * Карточку положили в колонку, которую другое устройство в это время удалило: карточка жива,
 * а её места нет. Она выходит на доску туда, где стояла колонка.
 */
export function releaseOrphans(doc: Y.Doc): void {
  const elements = readElements(doc).items;
  const byId = new Map(elements.map((element) => [element.id, element]));
  const records = doc.getMap<unknown>('elements');
  const writes = elements.flatMap((element) => {
    const parent = element.parentId === null ? undefined : byId.get(element.parentId);
    if (element.deletedAt !== null || parent === undefined || parent.deletedAt === null) return [];
    const changes = { parentId: null, x: parent.x, y: parent.y + element.y };
    const write = prepareRecordPatch(
      records,
      element.id,
      ElementSchema,
      changes,
      'Элемент не найден',
    );
    return write.ok ? [write.value] : [];
  });
  if (writes.length === 0) return;
  doc.transact(() => {
    writes.forEach((write) => {
      write();
    });
  }, MIGRATION_ORIGIN);
}
